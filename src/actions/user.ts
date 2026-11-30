"use server";

import prisma from "@/lib/prisma";
import { getUser } from "@/lib/auth/get-user";
import { serializeDecimals } from "@/lib/utils";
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

/** Recent orders for the logged-in user with items + payment info. */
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
            select: { id: true, name: true, sellPriceEtb: true },
          },
        },
      },
      payment: true,
    },
  });
  return serializeDecimals(data);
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

// ─────────────────────────────────────────────
// Step 2 — verify receipt + place order
// ─────────────────────────────────────────────

const placeOrderSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().min(1).max(99),
  requirements: z.record(z.string(), z.string().min(1)),
  receiptInput: z
    .string()
    .min(1, "Paste your Telebirr receipt URL or transaction number."),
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

  // ── Load product ──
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

  // ── Verify receipt via links.et (Telebirr only) ──
  const normalised = normaliseReceiptInput(receiptInput);
  if (!normalised) {
    return {
      ok: false,
      error:
        "That doesn't look like a Telebirr receipt. Paste the receipt URL " +
        "(https://transactioninfo.ethiotelecom.et/receipt/…) or the " +
        "transaction number (8–14 letters/digits).",
    };
  }

  // Stable idempotency key so a retry with the same receipt replays the
  // same links.et request (same requestId → no wasted quota).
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
        : { reference: normalised.reference, waitMs: 20_000, idempotencyKey },
    );
  } catch (err) {
    if (err instanceof LinksEtError) {
      return { ok: false, error: mapLinksError(err), code: err.code };
    }
    return { ok: false, error: "Couldn't verify receipt. Try again." };
  }

  // ── 202: keep polling inline before giving up ──
  if ("processingStatus" in verifyResult) {
    try {
      const polled = await pollVerification(verifyResult.requestId, 25_000);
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

  // ── Extract amount + reference ──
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

  // ── Check duplicate ──
  const existing = await prisma.payment.findUnique({
    where: { receiptReference: extracted.reference },
  });
  if (existing) {
    return { ok: false, error: "This receipt has already been used." };
  }

  // ── Extract player info for database record ──
  const primaryIdKey =
    Object.keys(requirements).find((k) =>
      ["player_id", "uid", "id"].includes(k.toLowerCase()),
    ) ?? Object.keys(requirements)[0];

  const playerIdVal = primaryIdKey
    ? String(requirements[primaryIdKey]).trim()
    : null;
  const serverIdVal =
    requirements.server ??
    requirements.zone_id ??
    requirements.region ??
    null;

  // ── Create order + payment (local) ──
  const orderReference = `ORD-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
  const providerOrderId = crypto.randomUUID();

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

  // ── Create provider order (outside transaction — idempotent by providerOrderId) ──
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
    // Provider failed after payment was captured — mark for manual review.
    // The webhook or a manual reconciler will retry with the same
    // providerOrderId (which is persisted as the idempotency key).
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

const TELEBIRR_HOST = "transactioninfo.ethiotelecom.et";

/** Telebirr references: 8–14 letters/digits, no suffix. */
const TELEBIRR_REF_RE = /^[A-Z0-9]{8,14}$/i;

/** Path segment after `/receipt/` in a Telebirr URL. */
const TELEBIRR_URL_RE =
  /^https?:\/\/transactioninfo\.ethiotelecom\.et\/receipt\/([A-Z0-9]{8,14})\/?$/i;

type NormalisedReceipt =
  | { kind: "url"; url: string }
  | { kind: "reference"; reference: string };

/**
 * Accepts exactly the two shapes Telebirr users will paste:
 *
 *  1. Full URL   → https://transactioninfo.ethiotelecom.et/receipt/DJ89JLJOR9
 *  2. Bare ref   → DJ89JLJOR9
 *
 * Also tolerates:
 *  - URLs without the `https://` prefix (common when copying from SMS)
 *  - Surrounding whitespace
 *  - Trailing slashes on the URL
 *
 * Returns `null` for anything else — including non-Telebirr URLs — so the
 * caller can surface a clear message *before* burning a links.et call.
 */
function normaliseReceiptInput(raw: string): NormalisedReceipt | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Already a URL with protocol — must be a Telebirr receipt URL.
  if (/^https?:\/\//i.test(trimmed)) {
    const match = trimmed.match(TELEBIRR_URL_RE);
    if (match) {
      return {
        kind: "url",
        url: `https://${TELEBIRR_HOST}/receipt/${match[1].toUpperCase()}`,
      };
    }
    return null;
  }

  // URL without protocol: `transactioninfo.ethiotelecom.et/receipt/ABC12345`
  const noProto = trimmed.replace(/^\/+/, "");
  if (noProto.toLowerCase().startsWith(`${TELEBIRR_HOST}/`)) {
    const withProto = `https://${noProto}`;
    const match = withProto.match(TELEBIRR_URL_RE);
    if (match) {
      return {
        kind: "url",
        url: `https://${TELEBIRR_HOST}/receipt/${match[1].toUpperCase()}`,
      };
    }
    return null;
  }

  // Bare Telebirr reference
  if (TELEBIRR_REF_RE.test(trimmed)) {
    return { kind: "reference", reference: trimmed.toUpperCase() };
  }

  return null;
}

/**
 * After a 202, poll `GET /api/verify/{requestId}` until it resolves or the
 * budget runs out. Returns the resolved receipt on success, `null` on timeout.
 *
 * Hard errors (invalid requestId, revoked key) are re-thrown so the caller
 * can map them the same way it maps errors from `verifyReceipt`.
 */
async function pollVerification(
  requestId: string,
  budgetMs: number,
): Promise<VerifySuccess | null> {
  const interval = 3_000;
  const deadline = Date.now() + budgetMs;

  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, interval));

    try {
      const raw = (await getVerificationStatus(requestId)) as unknown as Record<
        string,
        unknown
      >;

      // Resolved: same success envelope shape as the POST response
      if (raw.ok === true && raw.receipt) {
        return raw as unknown as VerifySuccess;
      }

      // Still queued at links.et — keep polling
      if (raw.processingStatus === "queued") continue;

      // Unknown shape — keep polling until the deadline
    } catch (err) {
      if (err instanceof LinksEtError && !err.retryable) {
        // Hard error (invalid requestId, revoked key, etc.)
        throw err;
      }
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
 * Extracts a numeric ETB amount and a stable reference string from a
 * links.et `Receipt` payload.
 *
 * Telebirr's HTML scraper returns camelCase (`receiptNo`, `totalAmount`,
 * `transactionNumber`); JSON sources use snake_case. Nested shapes like
 * `transaction.total` are also supported. References are uppercased so
 * duplicate detection is case-insensitive across the two input styles
 * (URL vs. bare reference).
 */
function extractReceipt(
  receipt: Receipt,
): { amount: number; reference: string } | null {
  const r = receipt as Record<string, unknown>;

  // ── amount ──────────────────────────────────────────────────────────
  const amountCandidates = [
    // snake_case
    "amount",
    "total_amount",
    "transaction_amount",
    "transferred_amount",
    "paid_amount",
    "value",
    // camelCase (telebirr-html, some CBE JSON)
    "totalAmount",
    "transactionAmount",
    "transferredAmount",
    "paidAmount",
    "receiptAmount",
    // nested shapes
    "transaction.total",
    "transaction.amount",
  ];

  let amount = NaN;
  for (const key of amountCandidates) {
    const v = key.includes(".")
      ? key.split(".").reduce<unknown>(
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

  // ── reference ───────────────────────────────────────────────────────
  const referenceCandidates = [
    // snake_case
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
    // camelCase (telebirr-html)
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