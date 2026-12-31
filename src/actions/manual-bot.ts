"use server";

import prisma from "@/lib/prisma";
import { serializeDecimals } from "@/lib/utils";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { extractReceiptUrlFromInput, type ReceiptProvider } from "@/lib/receipt-url";
import { validateReceipt } from "@/lib/receipt-validation";
import { isPaymentMethodKey } from "@/lib/payment-methods";
import {
  notifyAdminsNewManualOrder,
  notifyManualOrderStatusChange,
} from "@/lib/telegram";

/** Bot-side manual order actions (no web session — userId comes from ctx.state.user). */

export async function getManualCategoriesBot() {
  const data = await prisma.manualProduct.findMany({
    where: { isActive: true, isCategory: true, parentId: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      children: {
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        include: { _count: { select: { children: { where: { isActive: true } } } } },
      },
    },
  });
  return serializeDecimals(data);
}

export async function getManualNodeBot(id: string) {
  const data = await prisma.manualProduct.findFirst({
    where: { id, isActive: true },
    include: {
      children: {
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        include: { _count: { select: { children: { where: { isActive: true } } } } },
      },
      parent: true,
    },
  });
  return serializeDecimals(data);
}

const createSchema = z.object({
  userId: z.string().min(1),
  manualProductId: z.string().min(1),
  quantity: z.number().int().min(1).max(99),
  email: z.string().trim().max(254).optional(),
  username: z.string().trim().max(120).optional(),
  password: z.string().max(200).optional(),
});

export type CreateManualBotResult =
  | { ok: true; orderId: string; reference: string; totalAmountEtb: number }
  | { ok: false; error: string };

export async function createAwaitingManualOrderBot(
  input: z.infer<typeof createSchema>,
): Promise<CreateManualBotResult> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid input." };

  const product = await prisma.manualProduct.findFirst({
    where: { id: parsed.data.manualProductId, isActive: true, isCategory: false },
  });
  if (!product) return { ok: false, error: "Product unavailable." };

  const email = parsed.data.email?.trim() || null;
  const username = parsed.data.username?.trim() || null;
  const password = parsed.data.password || null;
  if (product.requiresEmail && !email) return { ok: false, error: "Email is required for this product." };
  if (product.requiresUsername && !username) return { ok: false, error: "Username is required for this product." };
  if (product.requiresPassword && !password) return { ok: false, error: "Password is required for this product." };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Please enter a valid email address." };

  const total = product.priceEtb.mul(parsed.data.quantity);
  const order = await prisma.manualOrder.create({
    data: {
      userId: parsed.data.userId,
      manualProductId: product.id,
      productName: product.name,
      unitPriceEtb: product.priceEtb,
      quantity: parsed.data.quantity,
      totalAmountEtb: total,
      email,
      username,
      password,
      status: "AWAITING_PAYMENT",
    },
  });
  revalidatePath("/orders");
  return { ok: true, orderId: order.id, reference: order.reference, totalAmountEtb: Number(total) };
}

const submitSchema = z.object({
  userId: z.string().min(1),
  orderId: z.string().min(1),
  receiptInput: z.string().min(1),
  chosenMethod: z.string().optional(),
});

export type SubmitManualBotResult =
  | { ok: true; reference: string; detectedProvider: ReceiptProvider }
  | { ok: false; error: string; code?: string };

export async function submitManualReceiptBot(
  input: z.infer<typeof submitSchema>,
): Promise<SubmitManualBotResult> {
  const parsed = submitSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid input." };
  void (parsed.data.chosenMethod && isPaymentMethodKey(parsed.data.chosenMethod) ? parsed.data.chosenMethod : null);

  const order = await prisma.manualOrder.findFirst({
    where: { id: parsed.data.orderId, userId: parsed.data.userId },
    include: { payment: true },
  });
  if (!order) return { ok: false, error: "Order not found." };
  if (order.payment) return { ok: true, reference: order.reference, detectedProvider: "telebirr" };
  if (order.status !== "AWAITING_PAYMENT") return { ok: false, error: "This order is no longer awaiting payment." };
  if (Date.now() - order.createdAt.getTime() > 30 * 60_000) {
    await prisma.manualOrder.deleteMany({ where: { id: order.id, userId: parsed.data.userId, status: "AWAITING_PAYMENT", payment: { is: null } } });
    return { ok: false, error: "This order expired after 30 minutes. Please create a new order." };
  }

  const extracted = extractReceiptUrlFromInput(parsed.data.receiptInput);
  if (!extracted) return { ok: false, error: "Couldn't find a supported payment receipt URL." };

  const existing = await prisma.payment.findUnique({ where: { receiptReference: extracted.reference } });
  if (existing) return { ok: false, code: "DUPLICATE_RECEIPT", error: "This receipt has already been used." };

  const validation = await validateReceipt({ url: extracted.url, provider: extracted.provider, expectedEtb: Number(order.totalAmountEtb) });
  if (!validation.ok) return { ok: false, error: validation.error, code: validation.code };

  try {
    await prisma.$transaction([
      prisma.payment.create({
        data: {
          manualOrderId: order.id,
          amountEtb: order.totalAmountEtb,
          receiptReference: extracted.reference,
          status: "VERIFIED",
          paymentProvider: validation.paymentProvider,
          providerRaw: validation.providerRaw as import("@/generated/prisma/client").Prisma.InputJsonValue,
          verifiedAt: new Date(),
        },
      }),
      prisma.manualOrder.update({ where: { id: order.id }, data: { status: "PAID" } }),
    ]);
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === "P2002") return { ok: false, code: "DUPLICATE_RECEIPT", error: "This receipt has already been used." };
    return { ok: false, error: "Couldn't save payment. Please try again." };
  }

  await notifyManualOrderStatusChange(order.id, "PAID", "AWAITING_PAYMENT");
  await notifyAdminsNewManualOrder(order.id);
  revalidatePath("/orders");
  revalidatePath("/payments");
  revalidatePath("/admin/manual-orders");
  return { ok: true, reference: order.reference, detectedProvider: extracted.provider };
}

export async function cancelAwaitingManualOrderBot(input: { orderId: string; userId: string }) {
  const deleted = await prisma.manualOrder.deleteMany({
    where: { id: input.orderId, userId: input.userId, status: "AWAITING_PAYMENT", payment: { is: null } },
  });
  return deleted.count === 1;
}
