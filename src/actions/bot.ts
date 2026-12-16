"use server";

import prisma from "@/lib/prisma";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createHash, randomUUID } from "node:crypto";
import {
  verifyReceipt,
  getVerificationStatus,
  LinksEtError,
  type VerifySuccess,
  type VerificationStatusResponse,
} from "@/lib/payment";
import { extractReceiptUrlFromInput, matchesAllowedReceiverName } from "@/lib/receipt-url";
import {
  extractReceiptDate,
  checkReceiptNotBefore,
  checkReceiptFreshness,
} from "@/lib/receipt-date";
import {
  validatePlayer,
  createOrder as createShopOrder,
  type OrderItem as ShopOrder,
} from "@/lib/shop2topup";
import {
  ensureProviderCanCover,
  PROVIDER_LOW_BALANCE_MESSAGE,
} from "@/lib/provider-balance";
import { PAYMENTNAME, PAYMENTNUMBER } from "@/lib/constants";
import type { OrderStatus } from "@/generated/prisma/enums";
import { refundedReceiptIdentifier } from "@/lib/receipt-redaction";
import { Prisma } from "@/generated/prisma/client";

// ─────────────────────────────────────────────
// Requirements (no session)
// ─────────────────────────────────────────────

export async function getProductRequirementsBot(productId: string) {
  const product = await prisma.product.findFirst({
    where: { id: productId, isActive: true, inStock: true },
    select: {
      productType: true,
      category: {
        select: {
          requirementFields: { orderBy: { sortOrder: "asc" } },
        },
      },
    },
  });
  if (!product) return [];
  // Vouchers have no player fields.
  if (product.productType === "VOUCHER") return [];
  return product.category.requirementFields;
}

export async function getProductTypeBot(productId: string) {
  const product = await prisma.product.findFirst({
    where: { id: productId, isActive: true, inStock: true },
    select: { productType: true },
  });
  return product?.productType ?? null;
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
    select: { providerItemId: true, productType: true },
  });
  if (!product) return { ok: false, error: "Product unavailable." };

  // Vouchers have nothing to validate.
  if (product.productType === "VOUCHER") {
    return { ok: true, player: { id: "", name: "", region: null } };
  }
  if (!product.providerItemId) {
    return { ok: false, error: "This product cannot be verified." };
  }

  const reqs = parsed.data.requirements;
  const primaryIdKey =
    Object.keys(reqs).find((k) =>
      ["player_id", "uid", "id"].includes(k.toLowerCase()),
    ) ?? Object.keys(reqs)[0];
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

    const player = (
      response as {
        player?: { player_id: string; player_name: string; region?: string };
      }
    ).player;
    if (!player) {
      return {
        ok: false,
        error: "Player not found. Please double-check your ID.",
      };
    }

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
  const details = (err as { details?: { message?: string } })?.details;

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
    case "INSUFFICIENT_BALANCE":
    case "RELOAD_REQUIRED":
      return PROVIDER_LOW_BALANCE_MESSAGE;
    case "ACCOUNT_FROZEN":
    case "ACCOUNT_DISABLED":
      return "Ordering is temporarily paused. Please try again later.";
    case "INVALID_REQUIREMENTS":
    case "VALIDATION_ERROR":
      return "Some required fields are missing or invalid. Please check your inputs.";
    default:
      if (details?.message) {
        return details.message;
      }
      return "Couldn't verify player. Please check your details and try again.";
  }
}

/**
 * Provider rejections that mean "we couldn't place this order" (as opposed to
 * "something broke"). These are safe to retry by an admin after topping up.
 */
function mapProviderOrderError(err: unknown): {
  code: string | undefined;
  message: string;
  retryableAfterTopUp: boolean;
} {
  const code = (err as { code?: string })?.code;

  switch (code) {
    case "INSUFFICIENT_BALANCE":
      return {
        code,
        message: "Supplier wallet insufficient at order time.",
        retryableAfterTopUp: true,
      };
    case "RELOAD_REQUIRED":
      return {
        code,
        message: "Supplier account must be reloaded before ordering.",
        retryableAfterTopUp: true,
      };
    case "PRICE_INCREASED":
      return {
        code,
        message: "Supplier price rose above the protected expected price.",
        retryableAfterTopUp: true,
      };
    case "PRODUCT_UNAVAILABLE":
    case "OUT_OF_STOCK":
      return {
        code,
        message: "Product went out of stock before the order was placed.",
        retryableAfterTopUp: false,
      };
    case "ACCOUNT_FROZEN":
      return {
        code,
        message: "Supplier account is frozen.",
        retryableAfterTopUp: false,
      };
    default:
      return {
        code,
        message: err instanceof Error ? err.message : String(err),
        retryableAfterTopUp: false,
      };
  }
}

// ─────────────────────────────────────────────
// Order creation (AWAITING_PAYMENT first)
// ─────────────────────────────────────────────

const createOrderSchema = z.object({
  userId: z.string().min(1),
  productId: z.string().min(1),
  quantity: z.number().int().min(1).max(99),
  // Empty object = voucher (no player fields).
  requirements: z.record(z.string(), z.string().min(1)),
  playerName: z.string().optional(),
  playerRegion: z.string().optional(),
});

type CreateOrderResult =
  | { ok: true; orderId: string; reference: string; totalAmountEtb: number }
  | { ok: false; error: string; code?: string };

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
  if (!product.providerItemId) {
    return { ok: false, error: "This product cannot be fulfilled online." };
  }

  // ── Provider wallet guard ──
  // Same check as user.ts. Block the buyer *before* they send Telebirr
  // money, not after POST /orders/create fails with INSUFFICIENT_BALANCE.
  const providerCostUsd = product.providerPriceUsd
    ? product.providerPriceUsd.mul(parsed.data.quantity).toString()
    : null;

  const balance = await ensureProviderCanCover(providerCostUsd);
  if (!balance.ok) {
    return { ok: false, error: balance.error, code: balance.code };
  }

  const total = product.sellPriceEtb.mul(parsed.data.quantity);
  const { playerId, serverId } = extractPlayerFields(parsed.data.requirements);

  const reference = `ORD-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
  const providerOrderId = randomUUID();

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
          playerId,
          serverId,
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

function extractPlayerFields(requirements: Record<string, string>) {
  const keys = Object.keys(requirements);
  if (keys.length === 0) return { playerId: null, serverId: null };

  const primaryIdKey =
    keys.find((k) => ["player_id", "uid", "id"].includes(k.toLowerCase())) ??
    keys[0];

  const playerId = primaryIdKey
    ? String(requirements[primaryIdKey]).trim() || null
    : null;
  const serverId =
    requirements.server ?? requirements.zone_id ?? requirements.region ?? null;

  return { playerId, serverId };
}

// ─────────────────────────────────────────────
// Receipt submission + fulfilment (mirrors user.ts)
// ─────────────────────────────────────────────

const submitReceiptSchema = z.object({
  userId: z.string().min(1),
  orderId: z.string().min(1),
  receiptInput: z.string().min(1),
});

export type DeliveredVoucherBot = {
  code: string;
  serialNumber: string | null;
  expiryDate: string | null;
};

export type SubmitReceiptBotResult =
  | {
    ok: true;
    reference: string;
    orderStatus: OrderStatus;
    warning?: "REVIEW";
    vouchers?: DeliveredVoucherBot[];
  }
  | { ok: false; error: string; code?: string };

export async function cancelAwaitingOrderBot(input: { orderId: string; userId: string }) {
  const deleted = await prisma.order.deleteMany({
    where: {
      id: input.orderId,
      userId: input.userId,
      status: "AWAITING_PAYMENT",
      payment: { is: null },
    },
  });
  return deleted.count === 1;
}

export async function submitReceiptForOrderBot(
  input: z.infer<typeof submitReceiptSchema>,
): Promise<SubmitReceiptBotResult> {
  const parsed = submitReceiptSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid input." };

  const order = await prisma.order.findFirst({
    where: { id: parsed.data.orderId, userId: parsed.data.userId },
    include: {
      items: {
        include: {
          product: {
            include: { category: { include: { bigCategory: true } } },
          },
        },
      },
      payment: true,
    },
  });

  if (!order) return { ok: false, error: "Order not found." };

  // Idempotent replay.
  if (order.payment) {
    const vouchers = await collectVouchers(order.items[0]?.id);
    return {
      ok: true,
      reference: order.reference,
      orderStatus: order.status,
      warning: order.status === "MANUAL_REVIEW" ? "REVIEW" : undefined,
      vouchers,
    };
  }
  if (order.status !== "AWAITING_PAYMENT") {
    return {
      ok: false,
      error: `Order is ${order.status.toLowerCase().replace(/_/g, " ")}.`,
    };
  }
  if (Date.now() - order.createdAt.getTime() > 15 * 60_000) {
    await prisma.order.updateMany({ where: { id: order.id, status: "AWAITING_PAYMENT" }, data: { status: "CANCELLED" } });
    return { ok: false, error: "This order expired after 15 minutes. Please create a new order." };
  }
  if (order.items.length !== 1) {
    return { ok: false, error: "Cannot process this order automatically." };
  }

  const orderIdLocal = order.id;
  const orderRefLocal = order.reference;
  const orderTotalEtb = order.totalAmountEtb;

  const item = order.items[0]!;
  const product = item.product;

  if (!product.providerItemId) {
    return { ok: false, error: "This product cannot be fulfilled online." };
  }
  if (!item.providerOrderId) {
    return { ok: false, error: "Order is missing provider id." };
  }
  const providerItemId = product.providerItemId;
  const providerOrderIdLocal = item.providerOrderId;
  const itemQuantity = item.quantity;
  const itemRequirements = (item.requirements as Record<string, string>) ?? {};
  const itemExpectedUnitPriceUsd = item.expectedUnitPriceUsd?.toString();
  const isVoucher = product.productType === "VOUCHER";
  const totalNum = Number(orderTotalEtb);

  // ── Provider wallet guard (pre-payment) ──
  // Critical: once verifyReceipt succeeds the customer's ETB is gone.
  // If the supplier wallet can't fund the order we'd take money for
  // something we cannot deliver. Take the max of the current price and
  // the price snapshot locked at order creation — the provider may
  // charge up to `expected_unit_price`, so underestimating here would
  // reopen the exact race this guard exists to close.
  const currentUsd = product.providerPriceUsd;
  const snapshotUsd = item.expectedUnitPriceUsd;
  const unitCostUsd =
    !currentUsd
      ? snapshotUsd
      : !snapshotUsd
        ? currentUsd
        : currentUsd.gt(snapshotUsd)
          ? currentUsd
          : snapshotUsd;
  const providerCostUsd = unitCostUsd
    ? unitCostUsd.mul(itemQuantity).toString()
    : null;

  const balance = await ensureProviderCanCover(providerCostUsd);
  if (!balance.ok) {
    return { ok: false, code: balance.code, error: balance.error };
  }
  const requiresManualReview = balance.requiresManualReview === true;

  // ── Extract the receipt ──
  const extracted = extractReceiptUrlFromInput(parsed.data.receiptInput);
  if (!extracted) {
    return {
      ok: false,
      error: "Couldn't find a supported payment receipt URL. Paste the receipt URL, or a message containing its URL.",
    };
  }

  // Fast duplicate check.
  const existing = await prisma.payment.findUnique({
    where: { receiptReference: extracted.reference },
  });
  if (existing) {
    return {
      ok: false,
      code: "DUPLICATE_RECEIPT",
      error: "This receipt has already been used.",
    };
  }

  const idempotencyKey = `receipt-${createHash("sha256")
    .update(extracted.reference)
    .digest("hex")
    .slice(0, 32)}`;

  let verifyResult: Awaited<ReturnType<typeof verifyReceipt>>;
  try {
    verifyResult = await verifyReceipt({
      url: extracted.url,
      waitMs: 20_000,
      idempotencyKey,
      expect: {
        receiverAccount: PAYMENTNUMBER,
        receiverName: PAYMENTNAME[0],
        amount: totalNum,
      },
    });
  } catch (err) {
    if (err instanceof LinksEtError) {
      return { ok: false, error: mapLinksError(err), code: err.code };
    }
    return { ok: false, error: "Couldn't verify receipt. Try again." };
  }

  // ── 202 → poll inline ──
  let success: VerifySuccess;
  if ("processingStatus" in verifyResult) {
    let polled: VerificationStatusResponse | null;
    try {
      polled = await pollVerification(verifyResult.requestId, 25_000);
    } catch (err) {
      if (err instanceof LinksEtError) {
        return { ok: false, error: mapLinksError(err), code: err.code };
      }
      return {
        ok: false,
        code: "PENDING",
        error:
          "Verification is taking longer than expected. Try again in a " +
          "minute with the same receipt.",
      };
    }
    if (!polled) {
      return {
        ok: false,
        code: "PENDING",
        error:
          "Your receipt is still being verified by the bank. " +
          "This usually takes under a minute — please try again shortly.",
      };
    }
    if (polled.ok === false) {
      return { ok: false, error: "Receipt verification failed." };
    }
    success = polled;
  } else {
    success = verifyResult;
  }

  // ── Three checks ──

  if (success.history?.checkedBefore) {
    return {
      ok: false,
      code: "DUPLICATE_RECEIPT",
      error: "This receipt has already been used.",
    };
  }

  const receiver = success.receiverCheck;
  const receiverNameAccepted =
    receiver?.name === "match" ||
    matchesAllowedReceiverName(receiver?.receiver?.name, PAYMENTNAME);
  if (!receiver || receiver.account !== "match" || !receiverNameAccepted) {
    return {
      ok: false,
      error:
        `This receipt was not paid to the correct account. ` +
        `Please pay to ${PAYMENTNUMBER} (${PAYMENTNAME.join(" or ")}) and try again.`,
    };
  }

  const amount = success.amountCheck;
  if (!amount || amount.result === null) {
    return {
      ok: false,
      error: "We couldn't confirm the amount on this receipt.",
    };
  }
  if (amount.result === "under") {
    return {
      ok: false,
      error:
        `Receipt is for ${amount.paid?.toFixed(2) ?? "less"} ETB, ` +
        `but ${totalNum.toFixed(2)} ETB is required.`,
    };
  }

  // ── 4. Payment date (must be strictly after MIN_RECEIPT_DATE) ──
  const dateCheck = extractReceiptDate(success.receipt);
  if (!dateCheck.ok) {
    return {
      ok: false,
      code: "RECEIPT_DATE_UNREADABLE",
      error:
        "We couldn't confirm when this payment was made. " +
        "Please contact support with your receipt.",
    };
  }
  const dateError = checkReceiptNotBefore(dateCheck.date);
  if (dateError) {
    return { ok: false, code: "RECEIPT_TOO_OLD", error: dateError };
  }
  const freshnessError = checkReceiptFreshness(dateCheck.date);
  if (freshnessError) return { ok: false, code: "RECEIPT_TOO_OLD", error: freshnessError };

  // ── Persist payment + mark PAID ──
  try {
    await prisma.$transaction([
      prisma.payment.create({
        data: {
          orderId: orderIdLocal,
          amountEtb: orderTotalEtb,
          receiptReference: extracted.reference,
          status: "VERIFIED",
          verifiedAt: new Date(),
          // The full receipt/SMS body is deliberately not persisted.
        },
      }),
      prisma.order.update({
        where: { id: orderIdLocal },
        data: { status: "PAID" },
      }),
    ]);
  } catch (err) {
    const code = (err as { code?: string })?.code;
    const msg = err instanceof Error ? err.message : "";
    if (code === "P2002" || msg.includes("receiptReference")) {
      return {
        ok: false,
        code: "DUPLICATE_RECEIPT",
        error: "This receipt has already been used.",
      };
    }
    return { ok: false, error: "Couldn't save payment. Please try again." };
  }

  if (requiresManualReview) {
    await prisma.$transaction([
      prisma.order.update({ where: { id: orderIdLocal }, data: { status: "MANUAL_REVIEW" } }),
      prisma.orderItem.update({
        where: { id: item.id },
        data: {
          providerResponse: {
            manualReview: true,
            reason: "Shop2Topup wallet balance is below the required amount.",
            balanceUsd: balance.balanceUsd,
            requiredUsd: balance.requiredUsd,
            at: new Date().toISOString(),
          },
        },
      }),
    ]);
    revalidatePath("/orders");
    revalidatePath("/payments");
    revalidatePath("/admin/orders");
    return { ok: true, reference: orderRefLocal, orderStatus: "MANUAL_REVIEW", warning: "REVIEW" };
  }

  // ── Submit to shop2topup ──
  try {
    const providerResponse = await createShopOrder({
      order_id: providerOrderIdLocal,
      sub_category_id: providerItemId,
      quantity: itemQuantity,
      requirements: itemRequirements,
      expected_unit_price: itemExpectedUnitPriceUsd,
    });

    const providerOrder = (
      providerResponse as unknown as { order?: ShopOrder }
    ).order;

    const chargedAmountStr = providerOrder?.charged_amount ?? undefined;
    const unitPriceStr = (() => {
      const charged = providerOrder?.charged_amount;
      if (!charged || !itemQuantity) return undefined;
      const n = Number(charged) / itemQuantity;
      return Number.isFinite(n) ? n.toFixed(6) : undefined;
    })();
    const providerStatus = providerOrder?.status;

    let orderStatus: OrderStatus = "PROCESSING";

    if (providerStatus === "completed") {
      await prisma.orderItem.update({
        where: { id: item.id },
        data: {
          providerStatus: "COMPLETED",
          providerChargedUsd: chargedAmountStr,
          providerUnitPriceUsd: unitPriceStr,
          providerResponse: (providerOrder as object) ?? undefined,
        },
      });
      await prisma.order.update({
        where: { id: orderIdLocal },
        data: { status: "COMPLETED" },
      });
      orderStatus = "COMPLETED";

      const providerVouchers = providerOrder?.vouchers;
      if (providerVouchers?.length) {
        await prisma.voucherCode.createMany({
          data: providerVouchers.map((v) => ({
            orderItemId: item.id,
            code: v.code,
            serialNumber: v.serial_number ?? null,
            expiryDate: v.expiry_date ? new Date(v.expiry_date) : null,
            deliveredAt: new Date(),
          })),
          skipDuplicates: true,
        });
      }
    } else if (providerStatus === "refunded") {
      await prisma.orderItem.update({
        where: { id: item.id },
        data: {
          providerStatus: "REFUNDED",
          providerChargedUsd: chargedAmountStr,
          providerResponse: (providerOrder as object) ?? undefined,
        },
      });
      await prisma.order.update({
        where: { id: orderIdLocal },
        data: { status: "REFUNDED" },
      });
      const payment = await prisma.payment.findUnique({ where: { orderId: orderIdLocal }, select: { id: true, receiptReference: true } });
      if (payment) {
        await prisma.payment.update({
          where: { id: payment.id },
          data: {
            receiptReference: refundedReceiptIdentifier(payment.id, payment.receiptReference),
            providerRaw: Prisma.DbNull,
          },
        });
      }
      orderStatus = "REFUNDED";
    } else if (providerStatus === "partial") {
      await prisma.orderItem.update({
        where: { id: item.id },
        data: {
          providerStatus: "PARTIAL",
          providerChargedUsd: chargedAmountStr,
          providerResponse: (providerOrder as object) ?? undefined,
        },
      });
      await prisma.order.update({
        where: { id: orderIdLocal },
        data: { status: "PARTIALLY_REFUNDED" },
      });
      orderStatus = "PARTIALLY_REFUNDED";
    } else {
      await prisma.orderItem.update({
        where: { id: item.id },
        data: {
          providerStatus: "PENDING",
          providerChargedUsd: chargedAmountStr,
          providerUnitPriceUsd: unitPriceStr,
          providerResponse: (providerOrder as object) ?? undefined,
        },
      });
      await prisma.order.update({
        where: { id: orderIdLocal },
        data: { status: "PROCESSING" },
      });
      orderStatus = "PROCESSING";
    }

    const vouchers = isVoucher ? await collectVouchers(item.id) : undefined;

    revalidatePath("/orders");
    revalidatePath("/payments");
    return {
      ok: true,
      reference: orderRefLocal,
      orderStatus,
      vouchers,
    };
  } catch (err) {
    // Payment is captured but provider failed. Hand off to admin review.
    const mapped = mapProviderOrderError(err);

    await prisma.order.update({
      where: { id: orderIdLocal },
      data: { status: "MANUAL_REVIEW" },
    });
    await prisma.orderItem.update({
      where: { id: item.id },
      data: {
        providerResponse: {
          error: mapped.message,
          code: mapped.code ?? null,
          retryableAfterTopUp: mapped.retryableAfterTopUp,
          at: new Date().toISOString(),
        } as unknown as object,
      },
    });

    console.error("[bot/shop2topup] provider order creation failed", {
      orderId: orderIdLocal,
      reference: orderRefLocal,
      providerOrderId: providerOrderIdLocal,
      providerErrorCode: mapped.code,
      retryableAfterTopUp: mapped.retryableAfterTopUp,
      error: err,
    });

    revalidatePath("/orders");
    revalidatePath("/payments");
    revalidatePath("/admin/orders");
    return {
      ok: true,
      reference: orderRefLocal,
      orderStatus: "MANUAL_REVIEW",
      warning: "REVIEW",
    };
  }
}

async function collectVouchers(
  orderItemId: string | undefined,
): Promise<DeliveredVoucherBot[] | undefined> {
  if (!orderItemId) return undefined;
  const rows = await prisma.voucherCode.findMany({
    where: { orderItemId },
    orderBy: { createdAt: "asc" },
  });
  if (rows.length === 0) return undefined;
  return rows.map((v) => ({
    code: v.code,
    serialNumber: v.serialNumber,
    expiryDate: v.expiryDate ? v.expiryDate.toISOString() : null,
  }));
}

// ─────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────

async function pollVerification(
  requestId: string,
  budgetMs: number,
): Promise<VerificationStatusResponse | null> {
  const deadline = Date.now() + budgetMs;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 3_000));
    try {
      const raw = await getVerificationStatus(requestId);
      if (raw.ok === false) return raw;
      if (raw.ok === true && "receipt" in raw && raw.receipt) return raw;
      if (raw.processingStatus === "queued") continue;
    } catch (err) {
      if (err instanceof LinksEtError && !err.retryable) throw err;
    }
  }
  return null;
}

function mapLinksError(err: LinksEtError): string {
  switch (err.code) {
    case "invalid_key":
    case "revoked_key":
    case "missing_key":
      return "Payment verification is unavailable. Please contact support.";
    case "invalid_request":
      return "Payment verification request was rejected. Please contact support.";
    case "not_found":
      return "Verification session expired. Please try again.";
    case "quota_exceeded":
    case "image_cap_reached":
    case "ocr_daily_cap_reached":
      return "Daily verification limit reached. Please try again tomorrow.";
    case "rate_limited":
      return "Too many requests. Please wait a moment and retry.";
    default:
      if (err.httpStatus === 400) {
        return "Couldn't fetch the receipt. Check the URL or reference and try again.";
      }
      if (err.httpStatus === 502) {
        return "The receipt was found but couldn't be validated. Double-check the transaction number.";
      }
      return "Couldn't verify receipt. Please try again.";
  }
}
