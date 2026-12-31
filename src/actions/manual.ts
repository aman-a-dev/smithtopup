"use server";

import prisma from "@/lib/prisma";
import { getUser } from "@/lib/auth/get-user";
import { serializeDecimals } from "@/lib/utils";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { extractReceiptUrlFromInput, type ReceiptProvider } from "@/lib/receipt-url";
import { validateReceipt } from "@/lib/receipt-validation";
import { isPaymentMethodKey, paymentMethodByKey } from "@/lib/payment-methods";
import {
  notifyAdminsNewManualOrder,
  notifyManualOrderStatusChange,
} from "@/lib/telegram";

/**
 * Manual products = fulfilled by hand (Netflix accounts etc.), NOT via
 * shop2topup. Flow: pick category → product → quantity → credentials
 * (email/username/password per product flags) → checkout → pay (same
 * links.et receipt flow as regular orders) → ManualOrder PAID → admin
 * fulfils in /admin/manual-orders → bot notifies on every status change.
 */

async function requireUserSession() {
  const user = await getUser();
  if (!user) throw new Error("UNAUTHORIZED");
  return user;
}

export type ManualCredentials = {
  email?: string | null;
  username?: string | null;
  password?: string | null;
};

// ─────────────────────────────────────────────
// Catalog reads
// ─────────────────────────────────────────────

/** Active manual categories (isCategory=true, no parent) with sellable children. */
export async function getManualCategories() {
  const data = await prisma.manualProduct.findMany({
    where: { isActive: true, isCategory: true, parentId: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      children: {
        where: { isActive: true, isCategory: false },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      },
    },
  });
  return serializeDecimals(data);
}

/** Sellable manual products directly under the root (no parent category). */
export async function getRootManualProducts() {
  const data = await prisma.manualProduct.findMany({
    where: { isActive: true, isCategory: false, parentId: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return serializeDecimals(data);
}

export async function getManualProductById(id: string) {
  const data = await prisma.manualProduct.findFirst({
    where: { id, isActive: true, isCategory: false },
    include: { parent: true },
  });
  return serializeDecimals(data);
}

/** Children of a manual category (sellable products, or sub-categories). */
export async function getManualChildren(parentId: string) {
  const data = await prisma.manualProduct.findMany({
    where: { parentId, isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return serializeDecimals(data);
}

// ─────────────────────────────────────────────
// Create pending manual order (before payment)
// ─────────────────────────────────────────────

const createManualOrderSchema = z.object({
  manualProductId: z.string().min(1),
  quantity: z.number().int().min(1).max(99),
  email: z.string().trim().max(254).optional(),
  username: z.string().trim().max(120).optional(),
  password: z.string().max(200).optional(),
});

export type CreateManualOrderResult =
  | { ok: true; orderId: string; reference: string; totalAmountEtb: string }
  | { ok: false; error: string };

function validateCredentials(
  product: { requiresEmail: boolean; requiresUsername: boolean; requiresPassword: boolean },
  creds: ManualCredentials,
): string | null {
  if (product.requiresEmail && !creds.email?.trim()) return "Email is required for this product.";
  if (product.requiresUsername && !creds.username?.trim()) return "Username is required for this product.";
  if (product.requiresPassword && !creds.password?.trim()) return "Password is required for this product.";
  if (creds.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(creds.email.trim())) {
    return "Please enter a valid email address.";
  }
  return null;
}

export async function createPendingManualOrder(
  input: z.infer<typeof createManualOrderSchema>,
): Promise<CreateManualOrderResult> {
  const user = await requireUserSession();
  const parsed = createManualOrderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };

  const product = await prisma.manualProduct.findFirst({
    where: { id: parsed.data.manualProductId, isActive: true, isCategory: false },
  });
  if (!product) return { ok: false, error: "Product unavailable." };

  const creds: ManualCredentials = {
    email: parsed.data.email ?? null,
    username: parsed.data.username ?? null,
    password: parsed.data.password ?? null,
  };
  const credError = validateCredentials(product, creds);
  if (credError) return { ok: false, error: credError };

  const total = product.priceEtb.mul(parsed.data.quantity);
  try {
    const order = await prisma.manualOrder.create({
      data: {
        userId: user.id,
        manualProductId: product.id,
        productName: product.name,
        unitPriceEtb: product.priceEtb,
        quantity: parsed.data.quantity,
        totalAmountEtb: total,
        email: creds.email?.trim() || null,
        username: creds.username?.trim() || null,
        password: creds.password || null,
        status: "AWAITING_PAYMENT",
      },
    });
    return { ok: true, orderId: order.id, reference: order.reference, totalAmountEtb: order.totalAmountEtb.toString() };
  } catch {
    return { ok: false, error: "Couldn't create order. Please try again." };
  }
}

// ─────────────────────────────────────────────
// Submit receipt + pay (mirrors regular flow, no provider fulfilment)
// ─────────────────────────────────────────────

const submitManualReceiptSchema = z.object({
  manualOrderId: z.string().min(1),
  receiptInput: z.string().min(1, "Paste a supported receipt URL, or a message containing its URL."),
  /** Optional bank the user picked — auto-detection from the URL always wins. */
  chosenMethod: z.string().optional(),
});

export type SubmitManualReceiptResult =
  | { ok: true; orderId: string; reference: string; detectedProvider: ReceiptProvider; chosenMethod?: string | null }
  | { ok: false; error: string; code?: string };

export async function submitManualReceipt(
  input: z.infer<typeof submitManualReceiptSchema>,
): Promise<SubmitManualReceiptResult> {
  const user = await requireUserSession();
  const parsed = submitManualReceiptSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };

  const { manualOrderId, receiptInput } = parsed.data;
  const chosenMethod = parsed.data.chosenMethod && isPaymentMethodKey(parsed.data.chosenMethod) ? parsed.data.chosenMethod : null;

  const order = await prisma.manualOrder.findFirst({
    where: { id: manualOrderId, userId: user.id },
    include: { payment: true },
  });
  if (!order) return { ok: false, error: "Order not found." };
  if (order.payment) {
    return { ok: true, orderId: order.id, reference: order.reference, detectedProvider: "telebirr" };
  }
  if (order.status !== "AWAITING_PAYMENT") {
    return { ok: false, error: "This order is no longer awaiting payment." };
  }
  if (Date.now() - order.createdAt.getTime() > 30 * 60_000) {
    await prisma.manualOrder.deleteMany({ where: { id: order.id, userId: user.id, status: "AWAITING_PAYMENT", payment: { is: null } } });
    return { ok: false, error: "This order expired after 30 minutes. Please create a new order." };
  }

  const extracted = extractReceiptUrlFromInput(receiptInput);
  if (!extracted) {
    return { ok: false, error: "Couldn't find a supported payment receipt URL. Paste the receipt URL, or a message containing its URL." };
  }

  const existing = await prisma.payment.findUnique({ where: { receiptReference: extracted.reference } });
  if (existing) return { ok: false, error: "This receipt has already been used." };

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
    if (code === "P2002") return { ok: false, error: "This receipt has already been used." };
    return { ok: false, error: "Couldn't save payment. Please try again." };
  }

  await notifyManualOrderStatusChange(order.id, "PAID", "AWAITING_PAYMENT");
  await notifyAdminsNewManualOrder(order.id);
  revalidatePath("/orders");
  revalidatePath("/payments");
  revalidatePath("/admin/manual-orders");

  return {
    ok: true,
    orderId: order.id,
    reference: order.reference,
    detectedProvider: extracted.provider,
    chosenMethod,
  };
}

/** The user's manual orders (shown alongside regular orders). */
export async function getUserManualOrders(limit = 50) {
  const user = await requireUserSession();
  const data = await prisma.manualOrder.findMany({
    where: { userId: user.id },
    take: limit,
    orderBy: { createdAt: "desc" },
    include: { payment: true, manualProduct: { select: { id: true, name: true, imageUrl: true, icon: true } } },
  });
  return serializeDecimals(data);
}

export async function deleteAwaitingManualOrder(orderId: string) {
  const user = await requireUserSession();
  const deleted = await prisma.manualOrder.deleteMany({
    where: { id: orderId, userId: user.id, status: "AWAITING_PAYMENT", payment: { is: null } },
  });
  if (deleted.count !== 1) return { ok: false as const, error: "This order is no longer awaiting payment." };
  revalidatePath("/orders");
  return { ok: true as const };
}

export { paymentMethodByKey };
