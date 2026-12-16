"use server";

import prisma from "@/lib/prisma";
import { getUser } from "@/lib/auth/get-user";
import { serializeDecimals } from "@/lib/utils";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createHash, randomUUID } from "node:crypto";
import {
  verifyReceipt,
  getVerificationStatus,
  LinksEtError,
  type Receipt,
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
import { refundedReceiptIdentifier } from "@/lib/receipt-redaction";
import { Prisma } from "@/generated/prisma/client";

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
      order: { userId: user.id },
    },
    orderBy: { createdAt: "desc" },
    include: {
      order: {
        include: { items: { include: { product: { select: { name: true } } } } },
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
  if (Date.now() - order.createdAt.getTime() > 15 * 60_000) {
    await prisma.order.updateMany({ where: { id: order.id, status: "AWAITING_PAYMENT" }, data: { status: "CANCELLED" } });
    return { ok: false, error: "This order expired after 15 minutes. Please create a new order." };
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

  // Stable idempotency key — same receipt always maps to the same key.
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

  // ── Handle 202 (still processing) by polling inline ──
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
          "Verification is taking longer than expected. Please try again in " +
          "a minute with the same receipt.",
      };
    }

    if (!polled) {
      return {
        ok: false,
        code: "PENDING",
        error:
          "Your receipt is still being verified by the bank. This usually " +
          "takes under a minute — please wait a moment and try again with " +
          "the same receipt (nothing has been charged yet).",
      };
    }
    if (polled.ok === false) {
      return {
        ok: false,
        error:
          "Receipt verification failed. Please check the receipt and try again.",
      };
    }
    success = polled;
  } else {
    success = verifyResult;
  }

  // ── The three checks ──

  // 1. Duplicate (links.et history)
  if (success.history?.checkedBefore) {
    return { ok: false, error: "This receipt has already been used." };
  }

  // 2. Receiver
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

  // 3. Amount
  const amount = success.amountCheck;
  if (!amount || amount.result === null) {
    return {
      ok: false,
      error:
        "We couldn't confirm the amount on this receipt. " +
        "Please try again or contact support.",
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
  // ── STEP: Persist payment + mark order PAID atomically ──
  try {
    await prisma.$transaction([
      prisma.payment.create({
        data: {
          orderId: orderIdLocal,
          amountEtb: orderTotalEtb,
          receiptReference: extracted.reference,
          status: "VERIFIED",
          verifiedAt: new Date(),
          // Do not persist the full receipt/SMS payload. A minimal verified record is enough.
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
// ─────────────────────────────────────────────
// DEPRECATED — Step 2 (atomic create + verify)
// Kept for the bot flows that still call it. Once the bot migrates to
// createPendingOrder + submitReceiptAndFulfill, delete this entirely.
// ─────────────────────────────────────────────

const placeOrderSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().min(1).max(99),
  requirements: z.record(z.string(), z.string().min(1)),
  receiptInput: z
    .string()
    .min(1, "Paste a supported receipt URL, or a message containing its URL."),
  playerName: z.string().optional(),
  playerRegion: z.string().optional(),
});

export type PlaceOrderResult =
  | {
    ok: true;
    orderId: string;
    reference: string;
    warning?: "REVIEW";
  }
  | { ok: false; error: string; code?: string };

export async function placeOrderWithVerifiedPayment(
  input: z.infer<typeof placeOrderSchema>,
): Promise<PlaceOrderResult> {
  const user = await requireUserSession();

  const parsed = placeOrderSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid input.",
    };
  }
  const { productId, quantity, requirements, receiptInput } = parsed.data;

  const product = await prisma.product.findFirst({
    where: { id: productId, isActive: true, inStock: true },
    include: { category: { include: { bigCategory: true } } },
  });
  if (!product) return { ok: false, error: "Product unavailable." };
  if (!product.providerItemId) {
    return { ok: false, error: "This product cannot be fulfilled online." };
  }

  const totalAmount = product.sellPriceEtb.mul(quantity);
  const totalNum = Number(totalAmount);
  const providerCostUsd = product.providerPriceUsd
    ? product.providerPriceUsd.mul(quantity).toString()
    : null;
  const balance = await ensureProviderCanCover(providerCostUsd);
  if (!balance.ok) {
    return { ok: false, error: balance.error, code: balance.code };
  }
  const normalised = normaliseReceiptInput(receiptInput);
  if (!normalised) {
    return {
      ok: false,
      error:
        "That doesn't look like a supported receipt URL. Paste the receipt URL " +
        "or a message that contains the URL.",
    };
  }

  const idempotencyKey = `receipt-${createHash("sha256")
    .update(
      normalised.kind === "url" ? normalised.url : normalised.reference,
    )
    .digest("hex")
    .slice(0, 32)}`;

  let verifyResult: Awaited<ReturnType<typeof verifyReceipt>>;
  try {
    verifyResult = await verifyReceipt(
      normalised.kind === "url"
        ? { url: normalised.url, waitMs: 20_000, idempotencyKey }
        : {
          reference: normalised.reference,
          waitMs: 20_000,
          idempotencyKey,
        },
    );
  } catch (err) {
    if (err instanceof LinksEtError) {
      return { ok: false, error: mapLinksError(err), code: err.code };
    }
    return { ok: false, error: "Couldn't verify receipt. Try again." };
  }

  if ("processingStatus" in verifyResult) {
    try {
      const polled = await pollVerification(verifyResult.requestId, 25_000);
      if (!polled || polled.ok === false) {
        return {
          ok: false,
          code: "PENDING",
          error:
            "Your receipt is still being verified by the bank. This usually " +
            "takes under a minute — please wait a moment and try again with " +
            "the same receipt (nothing has been charged yet).",
        };
      }
      verifyResult = polled;
    } catch (err) {
      if (err instanceof LinksEtError) {
        return { ok: false, error: mapLinksError(err), code: err.code };
      }
      return {
        ok: false,
        code: "PENDING",
        error:
          "Verification is taking longer than expected. Please try again in " +
          "a minute with the same receipt.",
      };
    }
  }

  const extracted = extractReceipt(verifyResult.receipt);
  if (!extracted) {
    return {
      ok: false,
      error: "We couldn't read the amount and reference from that receipt.",
    };
  }

  if (extracted.amount < totalNum - 0.01) {
    return {
      ok: false,
      error: `Receipt is for ${extracted.amount.toFixed(2)} ETB, but ${totalNum.toFixed(2)} ETB is required.`,
    };
  }

  const existing = await prisma.payment.findUnique({
    where: { receiptReference: extracted.reference },
  });
  if (existing) {
    return { ok: false, error: "This receipt has already been used." };
  }

  const { playerId: playerIdVal, serverId: serverIdVal } =
    extractPlayerFields(requirements);

  const orderReference = `ORD-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
  const providerOrderId = randomUUID();

  let order: { id: string; reference: string; itemId: string };
  try {
    const created = await prisma.order.create({
      data: {
        reference: orderReference,
        userId: user.id,
        status: "PAID",
        totalAmountEtb: totalAmount,
        items: {
          create: {
            productId: product.id,
            productName: product.name,
            categoryName: product.category.name,
            bigCategoryName: product.category.bigCategory.name,
            playerId: playerIdVal,
            serverId: serverIdVal,
            requirements,
            playerName: parsed.data.playerName ?? null,
            playerRegion: parsed.data.playerRegion ?? null,
            quantity,
            unitPriceEtb: product.sellPriceEtb,
            providerOrderId,
            expectedUnitPriceUsd: product.providerPriceUsd ?? null,
          },
        },
        payment: {
          create: {
            amountEtb: totalAmount,
            receiptReference: extracted.reference,
            status: "VERIFIED",
            verifiedAt: new Date(),
            providerRaw: verifyResult.receipt as unknown as object,
          },
        },
      },
      include: { items: true },
    });
    order = {
      id: created.id,
      reference: created.reference,
      itemId: created.items[0]!.id,
    };
  } catch (err) {
    const code = (err as { code?: string })?.code;
    const msg = err instanceof Error ? err.message : "";
    if (
      code === "P2002" ||
      msg.includes("receiptReference") ||
      msg.includes("Unique")
    ) {
      return { ok: false, error: "This receipt has already been used." };
    }
    return { ok: false, error: "Couldn't create order. Please try again." };
  }

  try {
    const providerResponse = await createShopOrder({
      order_id: providerOrderId,
      sub_category_id: product.providerItemId,
      quantity,
      requirements,
      expected_unit_price: product.providerPriceUsd?.toString(),
    });

    const providerOrder = (providerResponse as unknown as { order?: unknown })
      .order;

    await prisma.orderItem.update({
      where: { id: order.itemId },
      data: {
        providerStatus: "PENDING",
        providerResponse: (providerOrder as object) ?? undefined,
      },
    });
    await prisma.order.update({
      where: { id: order.id },
      data: { status: "PROCESSING" },
    });

    revalidatePath("/orders");
    revalidatePath("/payments");
    return { ok: true, orderId: order.id, reference: order.reference };
  } catch (err) {
    await prisma.order.update({
      where: { id: order.id },
      data: { status: "MANUAL_REVIEW" },
    });
    await prisma.orderItem.update({
      where: { id: order.itemId },
      data: {
        providerResponse: { error: String(err) } as unknown as object,
      },
    });

    revalidatePath("/orders");
    revalidatePath("/payments");
    return {
      ok: true,
      orderId: order.id,
      reference: order.reference,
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

/**
 * URL-only normaliser retained for the deprecated path. Messages are accepted
 * only when they contain a supported receipt URL.
 */
function normaliseReceiptInput(raw: string): NormalisedReceipt | null {
  const extracted = extractReceiptUrlFromInput(raw);
  return extracted ? { kind: "url", url: extracted.url } : null;
}

/**
 * After a 202, poll `GET /api/verify/{requestId}` until it resolves or the
 * budget runs out. Returns the resolved status (success or explicit failure)
 * or `null` on timeout.
 *
 * Hard errors (invalid requestId, revoked key) are re-thrown so the caller
 * can map them the same way it maps errors from `verifyReceipt`.
 */
async function pollVerification(
  requestId: string,
  budgetMs: number,
): Promise<VerificationStatusResponse | null> {
  const interval = 3_000;
  const deadline = Date.now() + budgetMs;

  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, interval));

    try {
      const raw = await getVerificationStatus(requestId);

      if (raw.ok === false) return raw;
      if (raw.ok === true && "receipt" in raw && raw.receipt) return raw;
      if (raw.processingStatus === "queued") continue;
    } catch (err) {
      if (err instanceof LinksEtError && !err.retryable) throw err;
      // Network blip or retryable links.et hiccup — keep polling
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
    case "not_an_image":
      return "That doesn't look like a receipt image.";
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
        return "The receipt was found but couldn't be validated. Double-check the transaction number and try again.";
      }
      return "Couldn't verify receipt. Please try again.";
  }
}

/**
 * Legacy helper — parses the `Receipt` object for amount/reference. Only
 * used by the deprecated `placeOrderWithVerifiedPayment`. The new flow
 * relies on `expect` + `history.checkedBefore` returned by links.et.
 */
function extractReceipt(
  receipt: Receipt,
): { amount: number; reference: string } | null {
  const r = receipt as Record<string, unknown>;

  const amountCandidates = [
    "amount",
    "total_amount",
    "transaction_amount",
    "transferred_amount",
    "paid_amount",
    "value",
    "totalAmount",
    "transactionAmount",
    "transferredAmount",
    "paidAmount",
    "receiptAmount",
    "transaction.total",
    "transaction.amount",
  ];

  let amount = NaN;
  for (const key of amountCandidates) {
    const v = key.includes(".")
      ? key
        .split(".")
        .reduce<unknown>(
          (acc, part) =>
            acc && typeof acc === "object"
              ? (acc as Record<string, unknown>)[part]
              : undefined,
          r,
        )
      : r[key];

    if (typeof v === "number" && Number.isFinite(v) && v > 0) {
      amount = v;
      break;
    }
    if (typeof v === "string") {
      const n = Number(v.replace(/[^0-9.]/g, ""));
      if (Number.isFinite(n) && n > 0) {
        amount = n;
        break;
      }
    }
  }

  const referenceCandidates = [
    "transaction_reference",
    "transaction_id",
    "transaction_number",
    "reference",
    "reference_no",
    "reference_number",
    "receipt_no",
    "receipt_number",
    "txn_id",
    "txn_ref",
    "id",
    "transactionReference",
    "transactionId",
    "transactionNumber",
    "referenceNo",
    "referenceNumber",
    "receiptNo",
    "receiptNumber",
    "txnId",
    "txnRef",
  ];

  let reference = "";
  for (const key of referenceCandidates) {
    const v = r[key];
    if (typeof v === "string" && v.trim().length >= 4) {
      reference = v.trim().toUpperCase();
      break;
    }
  }

  if (Number.isNaN(amount) || !reference) return null;
  return { amount, reference };
}
