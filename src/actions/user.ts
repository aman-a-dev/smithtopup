"use server";

import prisma from "@/lib/prisma";
import { getUser } from "@/lib/auth/get-user";
import { serializeDecimals } from "@/lib/utils";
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
import { refundedReceiptIdentifier } from "@/lib/receipt-redaction";
import { Prisma } from "@/generated/prisma/client";
import { notifyOrderStatusChange } from "@/lib/telegram";
import { isShop2TopupOutOfStock } from "@/lib/gtopup-fulfillment";
import { tryAutomaticFreeFireFallback } from "@/lib/gtopup-order-actions";

// ─────────────────────────────────────────────
// Shared helpers
// ─────────────────────────────────────────────

async function requireUserSession() {
  const user = await getUser();
  if (!user) throw new Error("UNAUTHORIZED");
  return user;
}

// ─────────────────────────────────────────────
// Catalog (read-only, any authenticated user)
// ─────────────────────────────────────────────

/** All active big-categories (Level 1) ordered by sort position. */
export async function getAllBigCategories() {
  const data = await prisma.bigCategory.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }],
    include: {
      categories: {
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
        include: {
          products: {
            where: { isActive: true, inStock: true },
            orderBy: { sortOrder: "asc" },
          },
        },
      },
    },
  });
  return serializeDecimals(data);
}

/** A single big-category (Level 1) — used by the category page header. */
export async function getBigCategoryById(id: string) {
  const data = await prisma.bigCategory.findFirst({
    where: { id, isActive: true },
    select: {
      id: true,
      name: true,
      description: true,
      imageUrl: true,
      icon: true,
    },
  });
  return serializeDecimals(data);
}

/** All active categories (Level 2). Optionally filtered by bigCategoryId. */
export async function getAllCategories(bigCategoryId?: string) {
  const where: { isActive: boolean; bigCategoryId?: string } = {
    isActive: true,
  };
  if (bigCategoryId) where.bigCategoryId = bigCategoryId;

  const data = await prisma.category.findMany({
    where,
    orderBy: { sortOrder: "asc" },
    include: {
      products: {
        where: { isActive: true, inStock: true },
        orderBy: { sortOrder: "asc" },
        include: {
          category: {
            select: {
              id: true,
              name: true,
              imageUrl: true,
              icon: true,
              bigCategory: {
                select: {
                  imageUrl: true,
                  icon: true,
                },
              },
            },
          },
        },
      },
      requirementFields: {
        orderBy: { sortOrder: "asc" },
      },
    },
  });
  return serializeDecimals(data);
}

/** All active products (Level 3), optionally filtered by categoryId. */
export async function getAllProducts(categoryId?: string) {
  const where: { isActive: boolean; inStock: boolean; categoryId?: string } = {
    isActive: true,
    inStock: true,
  };
  if (categoryId) where.categoryId = categoryId;

  const data = await prisma.product.findMany({
    where,
    orderBy: { sortOrder: "asc" },
    include: {
      category: {
        select: {
          id: true,
          name: true,
          imageUrl: true,
          icon: true,
          bigCategory: {
            select: {
              name: true,
              imageUrl: true,
              icon: true,
            },
          },
        },
      },
    },
  });
  return serializeDecimals(data);
}

// ─────────────────────────────────────────────
// User-owned data
// ─────────────────────────────────────────────
/** Recent orders for the logged-in user with items, player info, vouchers, and payment. */
export async function getUserOrders(limit: number = 50) {
  const user = await requireUserSession();

  const data = await prisma.order.findMany({
    where: { userId: user.id },
    take: limit,
    orderBy: { createdAt: "desc" },
    include: {
      items: {
        include: {
          product: {
            select: {
              id: true,
              name: true,
              productType: true,
              sellPriceEtb: true,
            },
          },
          vouchers: {
            orderBy: { createdAt: "asc" },
          },
        },
      },
      payment: true,
    },
  });
  return serializeDecimals(data);
}

/** Permanently remove a user's unpaid order while it is still awaiting payment. */
export async function deleteAwaitingPaymentOrder(orderId: string) {
  const user = await requireUserSession();
  const deleted = await prisma.order.deleteMany({
    where: {
      id: orderId,
      userId: user.id,
      status: "AWAITING_PAYMENT",
      payment: { is: null },
    },
  });
  if (deleted.count !== 1) {
    return { ok: false as const, error: "This order is no longer awaiting payment." };
  }
  revalidatePath("/orders");
  return { ok: true as const };
}

/** Toggle favourite: add if missing, remove if present. Returns updated list. */
export async function toggleFavorite(productId: string) {
  const user = await requireUserSession();

  const existing = await prisma.favourite.findUnique({
    where: { userId_productId: { userId: user.id, productId } },
  });

  if (existing) {
    await prisma.favourite.delete({ where: { id: existing.id } });
  } else {
    await prisma.favourite.create({
      data: { userId: user.id, productId },
    });
  }

  const data = await prisma.favourite.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    include: {
      product: {
        include: {
          category: {
            select: { name: true },
          },
        },
      },
    },
  });
  return serializeDecimals(data);
}

/** Favourite items for the logged-in user. */
export async function getUserFavourites() {
  const user = await requireUserSession();

  const data = await prisma.favourite.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    include: {
      product: {
        include: {
          category: {
            select: {
              name: true,
              imageUrl: true,
              icon: true,
              bigCategory: {
                select: { name: true, imageUrl: true, icon: true },
              },
            },
          },
        },
      },
    },
  });
  return serializeDecimals(data);
}

/** Payments linked to the logged-in user's orders. */
export async function getUserPayments() {
  const user = await requireUserSession();

  const data = await prisma.payment.findMany({
    where: {
      OR: [{ order: { userId: user.id } }, { manualOrder: { userId: user.id } }],
    },
    orderBy: { createdAt: "desc" },
    include: {
      order: {
        include: { items: { include: { product: { select: { name: true } } } } },
      },
      manualOrder: {
        select: { id: true, reference: true, productName: true, quantity: true },
      },
    },
  });
  return serializeDecimals(data);
}

// ─────────────────────────────────────────────
// Product requirements (for the verification form)
// ─────────────────────────────────────────────

export async function getProductRequirements(productId: string) {
  await requireUserSession();

  const product = await prisma.product.findFirst({
    where: { id: productId, isActive: true, inStock: true },
    select: {
      id: true,
      category: {
        select: {
          requirementFields: { orderBy: { sortOrder: "asc" } },
        },
      },
    },
  });

  if (!product) return null;
  return serializeDecimals(product.category.requirementFields);
}

export type ProductRequirement = NonNullable<
  Awaited<ReturnType<typeof getProductRequirements>>
>[number];

// ─────────────────────────────────────────────
// Step 1 — verify player via shop2topup
// ─────────────────────────────────────────────

const verifyPlayerSchema = z.object({
  productId: z.string().min(1),
  requirements: z.record(z.string(), z.string().min(1)),
});

export type VerifyPlayerResult =
  | {
    ok: true;
    player: { id: string; name: string; region: string | null };
  }
  | { ok: false; error: string };

export async function validatePlayerForProduct(
  input: z.infer<typeof verifyPlayerSchema>,
): Promise<VerifyPlayerResult> {
  await requireUserSession();

  const parsed = verifyPlayerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid form data." };

  const product = await prisma.product.findFirst({
    where: {
      id: parsed.data.productId,
      isActive: true,
      inStock: true,
    },
    select: { providerItemId: true },
  });

  if (!product) return { ok: false, error: "Product unavailable." };
  if (!product.providerItemId) {
    return { ok: false, error: "This product cannot be verified online." };
  }

  try {
    const requirements = parsed.data.requirements;

    // 1. Dynamically find the primary ID field (usually player_id, uid, or id)
    const primaryIdKey =
      Object.keys(requirements).find((k) =>
        ["player_id", "uid", "id"].includes(k.toLowerCase()),
      ) ?? Object.keys(requirements)[0];

    const playerId = primaryIdKey ? requirements[primaryIdKey] : "";

    // 2. Remove the primary ID from the extra requirements object
    const extraRequirements = { ...requirements };
    if (primaryIdKey) delete extraRequirements[primaryIdKey];

    const hasExtras = Object.keys(extraRequirements).length > 0;

    // 3. Call shop2topup. API expects player_id top-level as a string.
    const response = await validatePlayer({
      sub_category_id: product.providerItemId,
      player_id: String(playerId).trim(),
      ...(hasExtras ? { requirements: extraRequirements } : {}),
    });

    const player = (
      response as unknown as {
        player?: { player_id: string; player_name: string; region?: string };
      }
    ).player;

    if (!player) {
      return {
        ok: false,
        error: "Player not found. Check your ID and try again.",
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
      return "Player not found. Please double-check your ID and server settings.";
    case "PLAYER_CHECK_UNAVAILABLE":
      return "Player verification is temporarily unavailable. Try again shortly.";
    case "REGION_MISMATCH":
      return "The server/region you entered doesn't match this player.";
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
// Step 2a — create a pending order (before payment)
// ─────────────────────────────────────────────

const createPendingOrderSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().min(1).max(99),
  requirements: z.record(z.string(), z.string().min(1)),
  playerName: z.string().optional(),
  playerRegion: z.string().optional(),
});

export type CreatePendingOrderResult =
  | { ok: true; orderId: string; reference: string; totalAmountEtb: string }
  | { ok: false; error: string; code?: string };
function extractPlayerFields(requirements: Record<string, string>) {
  const primaryIdKey =
    Object.keys(requirements).find((k) =>
      ["player_id", "uid", "id"].includes(k.toLowerCase()),
    ) ?? Object.keys(requirements)[0];

  const playerId = primaryIdKey
    ? String(requirements[primaryIdKey]).trim()
    : null;
  const serverId =
    requirements.server ??
    requirements.zone_id ??
    requirements.region ??
    null;

  return { playerId, serverId };
}

/**
 * Creates an Order with status AWAITING_PAYMENT and its OrderItem.
 * No Payment yet — that is created only after the receipt verifies.
 * The providerOrderId is generated and persisted here so the eventual
 * POST /orders/create call is idempotent by that key.
 */
export async function createPendingOrder(
  input: z.infer<typeof createPendingOrderSchema>,
): Promise<CreatePendingOrderResult> {
  const user = await requireUserSession();

  const parsed = createPendingOrderSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid input.",
    };
  }
  const { productId, quantity, requirements } = parsed.data;

  const product = await prisma.product.findFirst({
    where: { id: productId, isActive: true, inStock: true },
    include: { category: { include: { bigCategory: true } } },
  });
  if (!product) return { ok: false, error: "Product unavailable." };
  if (!product.providerItemId) {
    return { ok: false, error: "This product cannot be fulfilled online." };
  }
  // ── Provider wallet guard ──
  // Compare our supplier cost (USD, provider price × quantity) against the
  // shop2topup wallet. Refusing here means the buyer is stopped *before*
  // they send any Telebirr money, not after.
  const providerCostUsd = product.providerPriceUsd
    ? product.providerPriceUsd.mul(quantity).toString()
    : null;

  const balance = await ensureProviderCanCover(providerCostUsd);
  if (!balance.ok) {
    return { ok: false, error: balance.error, code: balance.code };
  }
  const totalAmount = product.sellPriceEtb.mul(quantity);
  const { playerId, serverId } = extractPlayerFields(requirements);

  const orderReference = `ORD-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
  const providerOrderId = randomUUID();

  try {
    const order = await prisma.order.create({
      data: {
        reference: orderReference,
        userId: user.id,
        status: "AWAITING_PAYMENT",
        totalAmountEtb: totalAmount,
        items: {
          create: {
            productId: product.id,
            productName: product.name,
            categoryName: product.category.name,
            bigCategoryName: product.category.bigCategory.name,
            playerId,
            serverId,
            requirements,
            playerName: parsed.data.playerName ?? null,
            playerRegion: parsed.data.playerRegion ?? null,
            quantity,
            unitPriceEtb: product.sellPriceEtb,
            providerOrderId,
            expectedUnitPriceUsd: product.providerPriceUsd ?? null,
          },
        },
      },
    });

    return {
      ok: true,
      orderId: order.id,
      reference: order.reference,
      totalAmountEtb: order.totalAmountEtb.toString(),
    };
  } catch {
    return { ok: false, error: "Couldn't create order. Please try again." };
  }
}

// ─────────────────────────────────────────────
// Step 2b — submit receipt, verify against pending order, then fulfil
// ─────────────────────────────────────────────

const submitReceiptSchema = z.object({
  orderId: z.string().min(1),
  receiptInput: z
    .string()
    .min(1, "Paste a supported receipt URL, or a message containing its URL."),
  // Optional bank the customer picked in the UI. Auto-detection from the
  // receipt URL always wins — this never gates verification.
  chosenMethod: z.string().optional(),
});

export type DeliveredVoucher = {
  code: string;
  serialNumber: string | null;
  expiryDate: string | null;
};

export type SubmitReceiptResult =
  | {
    ok: true;
    orderId: string;
    reference: string;
    warning?: "REVIEW";
    vouchers?: DeliveredVoucher[];
  }
  | { ok: false; error: string; code?: string };

/**
 * Verifies the receipt via links.et with `expect`, then, on success,
 * creates the Payment + marks the order PAID, and submits the provider
 * order to shop2topup.
 */
export async function submitReceiptAndFulfill(
  input: z.infer<typeof submitReceiptSchema>,
): Promise<SubmitReceiptResult> {
  const user = await requireUserSession();

  const parsed = submitReceiptSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid input.",
    };
  }
  const { orderId: inputOrderId, receiptInput } = parsed.data;

  // ── Load the pending order ──
  const order = await prisma.order.findFirst({
    where: { id: inputOrderId, userId: user.id },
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

  // Idempotent replay: already has a payment attached.
  if (order.payment) {
    return {
      ok: true,
      orderId: order.id,
      reference: order.reference,
      warning: order.status === "MANUAL_REVIEW" ? "REVIEW" : undefined,
    };
  }
  if (order.status !== "AWAITING_PAYMENT") {
    return { ok: false, error: "This order is no longer awaiting payment." };
  }
  if (Date.now() - order.createdAt.getTime() > 30 * 60_000) {
    await prisma.order.deleteMany({ where: { id: order.id, userId: user.id, status: "AWAITING_PAYMENT", payment: { is: null } } });
    return { ok: false, error: "This order expired after 30 minutes. Please create a new order." };
  }
  if (order.items.length !== 1) {
    return {
      ok: false,
      error: "This order cannot be fulfilled automatically.",
    };
  }

  // ── Snapshot non-null fields up front. Narrowing across many awaits
  //    and try/catch blocks is fragile; explicit locals stay narrow.
  const orderIdLocal = order.id;
  const orderRefLocal = order.reference;
  const orderTotalEtb = order.totalAmountEtb;

  const item = order.items[0]!;
  const product = item.product;

  if (!product.providerItemId) {
    return { ok: false, error: "This product cannot be fulfilled online." };
  }
  if (!item.providerOrderId) {
    return {
      ok: false,
      error: "Order is missing provider id. Please contact support.",
    };
  }
  const providerItemId = product.providerItemId;
  const providerOrderIdLocal = item.providerOrderId;
  const itemQuantity = item.quantity;
  const itemRequirements = (item.requirements as Record<string, string>) ?? {};
  const itemExpectedUnitPriceUsd = item.expectedUnitPriceUsd?.toString();

  const totalNum = Number(orderTotalEtb);
  // ── Provider wallet guard (pre-payment) ──
  // This is the important one: once verifyReceipt() succeeds, the customer's
  // ETB is gone. If the supplier wallet can't fund POST /orders/create we'd
  // have taken money for an order we cannot place. Check first.
  const unitCostUsd =
    product.providerPriceUsd ?? item.expectedUnitPriceUsd ?? null;
  const providerCostUsd = unitCostUsd
    ? unitCostUsd.mul(itemQuantity).toString()
    : null;

  const balance = await ensureProviderCanCover(providerCostUsd);
  if (!balance.ok) {
    return { ok: false, code: balance.code, error: balance.error };
  }
  const requiresManualReview = balance.requiresManualReview === true;
  // ── Extract the receipt ──
  const extracted = extractReceiptUrlFromInput(receiptInput);
  if (!extracted) {
    return {
      ok: false,
      error:
        "Couldn't find a supported payment receipt URL. Paste the receipt URL, or a message containing its URL.",
    };
  }

  // Fast duplicate check in our own DB (before spending a links.et call).
  const existing = await prisma.payment.findUnique({
    where: { receiptReference: extracted.reference },
  });
  if (existing) {
    return { ok: false, error: "This receipt has already been used." };
  }


  const validation = await validateReceipt({ url: extracted.url, provider: extracted.provider, expectedEtb: totalNum });
  if (!validation.ok) return { ok: false, error: validation.error, code: validation.code };
  const paymentProvider = validation.paymentProvider;

  // ── STEP: Persist payment + mark order PAID atomically ──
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
      return { ok: false, error: "This receipt has already been used." };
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
    return { ok: true, orderId: orderIdLocal, reference: orderRefLocal, warning: "REVIEW" };
  }

  // ── STEP: Submit to shop2topup ──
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
    }

    // ── Collect voucher codes for the success screen ──
    let vouchers: DeliveredVoucher[] | undefined;
    if (product.productType === "VOUCHER") {
      const rows = await prisma.voucherCode.findMany({
        where: { orderItemId: item.id },
        orderBy: { createdAt: "asc" },
      });
      if (rows.length > 0) {
        vouchers = rows.map((v) => ({
          code: v.code,
          serialNumber: v.serialNumber,
          expiryDate: v.expiryDate ? v.expiryDate.toISOString() : null,
        }));
      }
    }

    revalidatePath("/orders");
    revalidatePath("/payments");
    return {
      ok: true,
      orderId: orderIdLocal,
      reference: orderRefLocal,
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
        console.error("[gtopup-fallback] fallback attempt could not be persisted", {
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
          orderId: orderIdLocal,
          reference: orderRefLocal,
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

    console.error("[shop2topup] provider order creation failed", {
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
      orderId: orderIdLocal,
      reference: orderRefLocal,
      warning: "REVIEW",
    };
  }
}
