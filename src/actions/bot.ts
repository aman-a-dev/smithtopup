"use server";

import prisma from "@/lib/prisma";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createHash } from "node:crypto";
import {
  verifyReceipt,
  getVerificationStatus,
  LinksEtError,
  type Receipt,
  type VerifySuccess,
} from "@/lib/payment";
import { validatePlayer, createOrder as createShopOrder } from "@/lib/shop2topup";
import type { OrderStatus } from "@/generated/prisma/enums";

// ─────────────────────────────────────────────
// Requirements (no session)
// ─────────────────────────────────────────────

export async function getProductRequirementsBot(productId: string) {
  const product = await prisma.product.findFirst({
    where: { id: productId, isActive: true, inStock: true },
    select: {
      category: {
        select: {
          requirementFields: { orderBy: { sortOrder: "asc" } },
        },
      },
    },
  });
  return product?.category.requirementFields ?? [];
}

// ─────────────────────────────────────────────
// Player verification (no session)
// ─────────────────────────────────────────────

const verifySchema = z.object({
  productId: z.string().min(1),
  requirements: z.record(z.string(), z.string().min(1)),
});

type VerifyResult =
  | { ok: true; player: { id: string; name: string; region: string | null } }
  | { ok: false; error: string };

export async function validatePlayerForProductBot(
  input: z.infer<typeof verifySchema>,
): Promise<VerifyResult> {
  const parsed = verifySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid form data." };

  const product = await prisma.product.findFirst({
    where: { id: parsed.data.productId, isActive: true, inStock: true },
    select: { providerItemId: true },
  });
  if (!product) return { ok: false, error: "Product unavailable." };
  if (!product.providerItemId) return { ok: false, error: "This product cannot be verified." };

  const reqs = parsed.data.requirements;
  const primaryIdKey =
    Object.keys(reqs).find((k) => ["player_id", "uid", "id"].includes(k.toLowerCase())) ??
    Object.keys(reqs)[0];
  const playerId = primaryIdKey ? reqs[primaryIdKey] : "";

  const extra = { ...reqs };
  if (primaryIdKey) delete extra[primaryIdKey];
  const hasExtras = Object.keys(extra).length > 0;

  try {
    const response = await validatePlayer({
      sub_category_id: product.providerItemId,
      player_id: String(playerId).trim(),
      ...(hasExtras ? { requirements: extra } : {}),
    });

    const player = (response as { player?: { player_id: string; player_name: string; region?: string } }).player;
    if (!player) return { ok: false, error: "Player not found. Please double-check your ID." };

    return {
      ok: true,
      player: {
        id: String(player.player_id),
        name: player.player_name,
        region: player.region ?? null,
      },
    };
  } catch (err) {
    return { ok: false, error: mapShopError(err) };
  }
}

function mapShopError(err: unknown): string {
  const code = (err as { code?: string })?.code;
  switch (code) {
    case "PLAYER_NOT_FOUND":
      return "Player not found. Check your ID and try again.";
    case "PLAYER_CHECK_UNAVAILABLE":
      return "Player verification is temporarily unavailable. Try again shortly.";
    case "REGION_MISMATCH":
      return "The server/region doesn't match this player.";
    case "PRODUCT_UNAVAILABLE":
    case "OUT_OF_STOCK":
      return "This product is currently unavailable.";
    default:
      return "Couldn't verify player. Please check your details and try again.";
  }
}

// ─────────────────────────────────────────────
// Order creation (Option A — AWAITING_PAYMENT first)
// ─────────────────────────────────────────────

const createOrderSchema = z.object({
  userId: z.string().min(1),
  productId: z.string().min(1),
  quantity: z.number().int().min(1).max(99),
  requirements: z.record(z.string(), z.string().min(1)),
  playerName: z.string().optional(),
  playerRegion: z.string().optional(),
});

type CreateOrderResult =
  | { ok: true; orderId: string; reference: string; totalAmountEtb: number }
  | { ok: false; error: string };

export async function createAwaitingOrderBot(
  input: z.infer<typeof createOrderSchema>,
): Promise<CreateOrderResult> {
  const parsed = createOrderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid input." };

  const product = await prisma.product.findFirst({
    where: { id: parsed.data.productId, isActive: true, inStock: true },
    include: { category: { include: { bigCategory: true } } },
  });
  if (!product) return { ok: false, error: "Product unavailable." };
  if (!product.providerItemId) return { ok: false, error: "This product cannot be fulfilled online." };

  const total = product.sellPriceEtb.mul(parsed.data.quantity);

  const primaryIdKey =
    Object.keys(parsed.data.requirements).find((k) =>
      ["player_id", "uid", "id"].includes(k.toLowerCase()),
    ) ?? Object.keys(parsed.data.requirements)[0];
  const playerIdVal = primaryIdKey ? String(parsed.data.requirements[primaryIdKey]).trim() : null;
  const serverIdVal =
    parsed.data.requirements.server ??
    parsed.data.requirements.zone_id ??
    parsed.data.requirements.region ??
    null;

  const reference = `ORD-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const providerOrderId = crypto.randomUUID();

  const order = await prisma.order.create({
    data: {
      reference,
      userId: parsed.data.userId,
      status: "AWAITING_PAYMENT",
      totalAmountEtb: total,
      items: {
        create: {
          productId: product.id,
          productName: product.name,
          categoryName: product.category.name,
          bigCategoryName: product.category.bigCategory.name,
          playerId: playerIdVal,
          serverId: serverIdVal,
          requirements: parsed.data.requirements,
          playerName: parsed.data.playerName ?? null,
          playerRegion: parsed.data.playerRegion ?? null,
          quantity: parsed.data.quantity,
          unitPriceEtb: product.sellPriceEtb,
          providerOrderId,
          expectedUnitPriceUsd: product.providerPriceUsd ?? null,
        },
      },
    },
  });

  revalidatePath("/orders");
  return {
    ok: true,
    orderId: order.id,
    reference: order.reference,
    totalAmountEtb: Number(total),
  };
}

// ─────────────────────────────────────────────
// Receipt submission (Option A — full state machine)
// ─────────────────────────────────────────────

const submitReceiptSchema = z.object({
  userId: z.string().min(1),
  orderId: z.string().min(1),
  receiptInput: z.string().min(1),
});

export type SubmitReceiptBotResult =
  | { ok: true; reference: string; orderStatus: OrderStatus; warning?: "REVIEW" }
  | { ok: false; error: string; code?: string };

export async function submitReceiptForOrderBot(
  input: z.infer<typeof submitReceiptSchema>,
): Promise<SubmitReceiptBotResult> {
  const parsed = submitReceiptSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid input." };

  const order = await prisma.order.findFirst({
    where: { id: parsed.data.orderId, userId: parsed.data.userId },
    include: {
      items: { include: { product: { select: { providerItemId: true } } } },
      payment: true,
    },
  });

  if (!order) return { ok: false, error: "Order not found." };
  if (order.status !== "AWAITING_PAYMENT") {
    return { ok: false, error: `Order is already ${order.status.toLowerCase().replace(/_/g, " ")}.` };
  }
  if (order.payment) {
    return { ok: false, error: "A receipt was already submitted for this order." };
  }

  const normalised = normaliseReceiptInput(parsed.data.receiptInput);
  if (!normalised) {
    return {
      ok: false,
      error:
        "That doesn't look like a Telebirr receipt. Paste the URL or the 8–14 character transaction number.",
    };
  }

  const idempotencyKey = `receipt-${createHash("sha256")
    .update(normalised.kind === "url" ? normalised.url : normalised.reference)
    .digest("hex").slice(0, 32)}`;

  let verifyResult: Awaited<ReturnType<typeof verifyReceipt>>;
  try {
    verifyResult = await verifyReceipt(
      normalised.kind === "url"
        ? { url: normalised.url, waitMs: 20_000, idempotencyKey }
        : { reference: normalised.reference, waitMs: 20_000, idempotencyKey },
    );
  } catch (err) {
    if (err instanceof LinksEtError && !err.retryable) {
      await persistFailure(order.id, normalised, order.totalAmountEtb, mapLinksError(err));
      return { ok: false, error: mapLinksError(err), code: err.code };
    }
    await persistManualReview(order.id, normalised, order.totalAmountEtb, "provider_error");
    return {
      ok: false,
      code: "MANUAL_REVIEW",
      error: "Verification is temporarily unavailable. Your order has been marked for review.",
    };
  }

  if ("processingStatus" in verifyResult) {
    try {
      const polled = await pollVerification(verifyResult.requestId, 10_000);
      if (!polled) {
        await persistManualReview(order.id, normalised, order.totalAmountEtb, "verification_timeout");
        return {
          ok: false,
          code: "MANUAL_REVIEW",
          error: "Verification is taking longer than expected. Your order has been marked for review.",
        };
      }
      verifyResult = polled;
    } catch (err) {
      await persistManualReview(order.id, normalised, order.totalAmountEtb, "poll_error");
      return { ok: false, code: "MANUAL_REVIEW", error: "Verification failed. Order marked for review." };
    }
  }

  const extracted = extractReceipt(verifyResult.receipt);
  if (!extracted) {
    await persistManualReview(order.id, normalised, order.totalAmountEtb, "unreadable_receipt");
    return { ok: false, code: "MANUAL_REVIEW", error: "Couldn't read the receipt. Order marked for review." };
  }

  const totalNum = Number(order.totalAmountEtb);

  if (extracted.amount < totalNum - 0.01) {
    await prisma.$transaction([
      prisma.payment.create({
        data: {
          orderId: order.id,
          amountEtb: order.totalAmountEtb,
          receiptReference: extracted.reference,
          status: "FAILED",
          failureReason: `Underpaid: ${extracted.amount.toFixed(2)} < ${totalNum.toFixed(2)}`,
          providerRaw: verifyResult.receipt as object,
        },
      }),
      prisma.order.update({ where: { id: order.id }, data: { status: "FAILED" } }),
    ]).catch(() => null);
    return {
      ok: false,
      error: `Receipt is for ${extracted.amount.toFixed(2)} ETB, but ${totalNum.toFixed(2)} ETB is required.`,
    };
  }

  // Persist VERIFIED + PAID (atomic)
  try {
    await prisma.$transaction([
      prisma.payment.create({
        data: {
          orderId: order.id,
          amountEtb: order.totalAmountEtb,
          receiptReference: extracted.reference,
          status: "VERIFIED",
          verifiedAt: new Date(),
          providerRaw: verifyResult.receipt as object,
        },
      }),
      prisma.order.update({ where: { id: order.id }, data: { status: "PAID" } }),
    ]);
  } catch (err) {
    const code = (err as { code?: string })?.code;
    const msg = err instanceof Error ? err.message : "";
    if (code === "P2002" || msg.includes("receiptReference") || msg.includes("Unique")) {
      return { ok: false, code: "DUPLICATE_RECEIPT", error: "This receipt has already been used." };
    }
    return { ok: false, error: "Couldn't save payment. Please try again." };
  }

  // Create provider order
  const item = order.items[0];
  const providerItemId = item?.product.providerItemId;
  if (!item || !providerItemId) {
    await prisma.order.update({ where: { id: order.id }, data: { status: "MANUAL_REVIEW" } });
    return {
      ok: true,
      reference: order.reference,
      orderStatus: "MANUAL_REVIEW",
      warning: "REVIEW",
    };
  }

  try {
    const reqs = (item.requirements as Record<string, string>) ?? {};
    const providerResponse = await createShopOrder({
      order_id: item.providerOrderId!,
      sub_category_id: providerItemId,
      quantity: item.quantity,
      requirements: reqs,
      expected_unit_price: item.expectedUnitPriceUsd?.toString(),
    });

    const providerOrder = (providerResponse as unknown as { order?: unknown }).order;

    await prisma.orderItem.update({
      where: { id: item.id },
      data: {
        providerStatus: "PENDING",
        providerResponse: (providerOrder as object) ?? undefined,
      },
    });
    await prisma.order.update({ where: { id: order.id }, data: { status: "PROCESSING" } });

    revalidatePath("/orders");
    revalidatePath("/payments");
    return { ok: true, reference: order.reference, orderStatus: "PROCESSING" };
  } catch (err) {
    await prisma.order.update({ where: { id: order.id }, data: { status: "MANUAL_REVIEW" } });
    await prisma.orderItem.update({
      where: { id: item.id },
      data: { providerResponse: { error: String(err) } as object },
    });

    revalidatePath("/orders");
    revalidatePath("/payments");
    return {
      ok: true,
      reference: order.reference,
      orderStatus: "MANUAL_REVIEW",
      warning: "REVIEW",
    };
  }
}

// ─────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────

type NormalisedReceipt =
  | { kind: "url"; url: string }
  | { kind: "reference"; reference: string };

const TELEBIRR_HOST = "transactioninfo.ethiotelecom.et";
const TELEBIRR_REF_RE = /^[A-Z0-9]{8,14}$/i;
const TELEBIRR_URL_RE = /^https?:\/\/transactioninfo\.ethiotelecom\.et\/receipt\/([A-Z0-9]{8,14})\/?$/i;

function normaliseReceiptInput(raw: string): NormalisedReceipt | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (/^https?:\/\//i.test(trimmed)) {
    const m = trimmed.match(TELEBIRR_URL_RE);
    if (m) return { kind: "url", url: `https://${TELEBIRR_HOST}/receipt/${m[1].toUpperCase()}` };
    return null;
  }
  const noProto = trimmed.replace(/^\/+/, "");
  if (noProto.toLowerCase().startsWith(`${TELEBIRR_HOST}/`)) {
    const m = `https://${noProto}`.match(TELEBIRR_URL_RE);
    if (m) return { kind: "url", url: `https://${TELEBIRR_HOST}/receipt/${m[1].toUpperCase()}` };
    return null;
  }
  if (TELEBIRR_REF_RE.test(trimmed)) return { kind: "reference", reference: trimmed.toUpperCase() };
  return null;
}

async function pollVerification(requestId: string, budgetMs: number): Promise<VerifySuccess | null> {
  const deadline = Date.now() + budgetMs;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 3_000));
    try {
      const raw = (await getVerificationStatus(requestId)) as unknown as Record<string, unknown>;
      if (raw.ok === true && raw.receipt) return raw as unknown as VerifySuccess;
      if (raw.processingStatus === "queued") continue;
    } catch (err) {
      if (err instanceof LinksEtError && !err.retryable) throw err;
    }
  }
  return null;
}

function receiptRefForStorage(
  orderId: string,
  kind: "pending" | "fail" | "review",
  normalised: NormalisedReceipt,
): string {
  if (normalised.kind === "reference") return normalised.reference;
  const m = normalised.url.match(/\/receipt\/([A-Z0-9]+)/i);
  if (m) return m[1].toUpperCase();
  return `${kind}-${orderId.slice(-12)}`;
}

async function persistFailure(
  orderId: string,
  normalised: NormalisedReceipt,
  amount: { toString(): string },
  reason: string,
) {
  await prisma.$transaction([
    prisma.payment.create({
      data: {
        orderId,
        amountEtb: amount as unknown as string,
        receiptReference: receiptRefForStorage(orderId, "fail", normalised),
        status: "FAILED",
        failureReason: reason,
      },
    }),
    prisma.order.update({ where: { id: orderId }, data: { status: "FAILED" } }),
  ]).catch(() => null);
  revalidatePath("/orders");
  revalidatePath("/payments");
}

async function persistManualReview(
  orderId: string,
  normalised: NormalisedReceipt,
  amount: { toString(): string },
  reason: string,
) {
  await prisma.$transaction([
    prisma.payment.create({
      data: {
        orderId,
        amountEtb: amount as unknown as string,
        receiptReference: receiptRefForStorage(orderId, "review", normalised),
        status: "MANUAL_REVIEW",
        failureReason: reason,
        providerRaw: { raw: normalised } as object,
      },
    }),
    prisma.order.update({ where: { id: orderId }, data: { status: "MANUAL_REVIEW" } }),
  ]).catch(() => null);
  revalidatePath("/orders");
  revalidatePath("/payments");
}

function mapLinksError(err: LinksEtError): string {
  switch (err.code) {
    case "invalid_key":
    case "revoked_key":
    case "missing_key":
      return "Payment verification is unavailable. Please contact support.";
    case "rate_limited":
      return "Too many requests. Please wait a moment and retry.";
    case "quota_exceeded":
    case "image_cap_reached":
    case "ocr_daily_cap_reached":
      return "Daily verification limit reached. Please try again later.";
    default:
      if (err.httpStatus === 400) return "Couldn't fetch the receipt. Check the URL or reference.";
      if (err.httpStatus === 502) return "The receipt was found but couldn't be validated.";
      return "Couldn't verify receipt.";
  }
}

function extractReceipt(receipt: Receipt): { amount: number; reference: string } | null {
  const r = receipt as Record<string, unknown>;

  const amountKeys = [
    "amount", "total_amount", "transaction_amount", "transferred_amount", "paid_amount", "value",
    "totalAmount", "transactionAmount", "transferredAmount", "paidAmount", "receiptAmount",
    "transaction.total", "transaction.amount",
  ];
  let amount = NaN;
  for (const k of amountKeys) {
    const v = k.includes(".")
      ? k.split(".").reduce<unknown>((acc, p) =>
        acc && typeof acc === "object" ? (acc as Record<string, unknown>)[p] : undefined, r)
      : r[k];
    if (typeof v === "number" && Number.isFinite(v) && v > 0) { amount = v; break; }
    if (typeof v === "string") {
      const n = Number(v.replace(/[^0-9.]/g, ""));
      if (Number.isFinite(n) && n > 0) { amount = n; break; }
    }
  }

  const refKeys = [
    "transaction_reference", "transaction_id", "transaction_number", "reference", "reference_no",
    "reference_number", "receipt_no", "receipt_number", "txn_id", "txn_ref", "id",
    "transactionReference", "transactionId", "transactionNumber", "referenceNo",
    "referenceNumber", "receiptNo", "receiptNumber", "txnId", "txnRef",
  ];
  let reference = "";
  for (const k of refKeys) {
    const v = r[k];
    if (typeof v === "string" && v.trim().length >= 4) { reference = v.trim().toUpperCase(); break; }
  }

  if (Number.isNaN(amount) || !reference) return null;
  return { amount, reference };
}