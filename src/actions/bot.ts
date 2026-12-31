"use server";

import prisma from "@/lib/prisma";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { extractReceiptUrlFromInput } from "@/lib/receipt-url";
import { validateReceipt } from "@/lib/receipt-validation";
import {
  validatePlayer,
  createOrder as createShopOrder,
  type OrderItem as ShopOrder,
} from "@/lib/shop2topup";
import {
  ensureProviderCanCover,
  PROVIDER_LOW_BALANCE_MESSAGE,
} from "@/lib/provider-balance";
import type { OrderStatus } from "@/generated/prisma/enums";
import { refundedReceiptIdentifier } from "@/lib/receipt-redaction";
import { Prisma } from "@/generated/prisma/client";
import { notifyOrderStatusChange } from "@/lib/telegram";
import { isShop2TopupOutOfStock } from "@/lib/gtopup-fulfillment";
import { tryAutomaticFreeFireFallback } from "@/lib/gtopup-order-actions";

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
  // Optional bank picked in the bot. Auto-detection from the receipt URL
  // always wins — this never gates verification.
  chosenMethod: z.string().optional(),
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
  if (Date.now() - order.createdAt.getTime() > 30 * 60_000) {
    await prisma.order.deleteMany({ where: { id: order.id, userId: parsed.data.userId, status: "AWAITING_PAYMENT", payment: { is: null } } });
    return { ok: false, error: "This order expired after 30 minutes. Please create a new order." };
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


  const validation = await validateReceipt({ url: extracted.url, provider: extracted.provider, expectedEtb: totalNum });
  if (!validation.ok) return { ok: false, error: validation.error, code: validation.code };
  const paymentProvider = validation.paymentProvider;

  // ── Persist payment + mark PAID ──
  try {
    await prisma.$transaction([
      prisma.payment.create({
        data: {
          orderId: orderIdLocal,
          amountEtb: orderTotalEtb,
          receiptReference: extracted.reference,
          status: "VERIFIED",
          paymentProvider,
          providerRaw: validation.providerRaw as Prisma.InputJsonValue,
          verifiedAt: new Date(),
        },
      }),
      prisma.order.update({
        where: { id: orderIdLocal },
        data: { status: "PAID" },
      }),
    ]);
    await notifyOrderStatusChange(orderIdLocal, "PAID", "AWAITING_PAYMENT");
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
    await notifyOrderStatusChange(orderIdLocal, "MANUAL_REVIEW", "PAID");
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
      await notifyOrderStatusChange(orderIdLocal, "COMPLETED", "PAID");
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
      await notifyOrderStatusChange(orderIdLocal, "REFUNDED", "PROCESSING");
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
      await notifyOrderStatusChange(orderIdLocal, "PARTIALLY_REFUNDED", "PROCESSING");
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
      await notifyOrderStatusChange(orderIdLocal, "PROCESSING", "PAID");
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
    let fallbackAttempt: Awaited<ReturnType<typeof tryAutomaticFreeFireFallback>> | null = null;
    if (isShop2TopupOutOfStock(err)) {
      try {
        fallbackAttempt = await tryAutomaticFreeFireFallback({
          orderId: orderIdLocal,
          orderItemId: item.id,
          previousShop2TopupOrderId: providerOrderIdLocal,
          bigCategoryProviderId: product.category.bigCategory.providerId,
          categoryProviderId: product.category.providerId,
          providerItemId,
          playerId: item.playerId,
          quantity: itemQuantity,
        });
      } catch (fallbackError) {
        console.error("[bot/gtopup-fallback] fallback attempt could not be persisted", {
          orderId: orderIdLocal,
          reference: orderRefLocal,
          error: fallbackError,
        });
      }
      if (fallbackAttempt?.ok) {
        revalidatePath("/orders");
        revalidatePath("/payments");
        revalidatePath("/admin/orders");
        return {
          ok: true,
          reference: orderRefLocal,
          orderStatus: fallbackAttempt.orderStatus,
          warning: fallbackAttempt.orderStatus === "MANUAL_REVIEW" ? "REVIEW" : undefined,
        };
      }
    }


    await prisma.order.update({
      where: { id: orderIdLocal },
      data: { status: "MANUAL_REVIEW" },
    });
    await notifyOrderStatusChange(orderIdLocal, "MANUAL_REVIEW", "PAID");
    await prisma.orderItem.update({
      where: { id: item.id },
      data: {
        providerResponse: {
          provider: fallbackAttempt?.result.uncertain ? "gtopup" : "shop2topup",
          error: mapped.message,
          code: mapped.code ?? null,
          retryableAfterTopUp: mapped.retryableAfterTopUp,
          at: new Date().toISOString(),
          ...(fallbackAttempt ? {
            fallback: {
              provider: "gtopup",
              error: fallbackAttempt.result.error,
              code: fallbackAttempt.result.code ?? null,
              creationUncertain: fallbackAttempt.result.uncertain,
            },
            ...(fallbackAttempt.result.uncertain ? { creationUncertain: true } : {}),
          } : {}),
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

