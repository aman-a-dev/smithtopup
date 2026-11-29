// "use server";

// import prisma from "@/lib/prisma";
// import { getUser } from "@/lib/auth/get-user";
// import { serializeDecimals } from "@/lib/utils";
// import { z } from "zod";
// import { revalidatePath } from "next/cache";
// import { verifyReceipt, LinksEtError, type Receipt } from "@/lib/payment";
// import { validatePlayer, createOrder as createShopOrder } from "@/lib/shop2topup";
// import type { RequirementFieldModel } from "@/generated/prisma/models";

// // ─────────────────────────────────────────────
// // Shared helpers
// // ─────────────────────────────────────────────

// async function requireUserSession() {
//   const user = await getUser();
//   if (!user) throw new Error("UNAUTHORIZED");
//   return user;
// }

// // ─────────────────────────────────────────────
// // Catalog (read-only, any authenticated user)
// // ─────────────────────────────────────────────

// /** All active big-categories (Level 1) ordered by sort position. */
// export async function getAllBigCategories() {
//   const data = await prisma.bigCategory.findMany({
//     where: { isActive: true },
//     orderBy: [{ sortOrder: "asc" }],
//     include: {
//       categories: {
//         where: { isActive: true },
//         orderBy: { sortOrder: "asc" },
//         include: {
//           products: {
//             where: { isActive: true, inStock: true },
//             orderBy: { sortOrder: "asc" },
//           },
//         },
//       },
//     },
//   });
//   return serializeDecimals(data);
// }

// /** A single big-category (Level 1) — used by the category page header. */
// export async function getBigCategoryById(id: string) {
//   const data = await prisma.bigCategory.findFirst({
//     where: { id, isActive: true },
//     select: {
//       id: true,
//       name: true,
//       description: true,
//       imageUrl: true,
//       icon: true,
//     },
//   });
//   return serializeDecimals(data);
// }

// /** All active categories (Level 2). Optionally filtered by bigCategoryId. */
// export async function getAllCategories(bigCategoryId?: string) {
//   const where: { isActive: boolean; bigCategoryId?: string } = {
//     isActive: true,
//   };
//   if (bigCategoryId) where.bigCategoryId = bigCategoryId;

//   const data = await prisma.category.findMany({
//     where,
//     orderBy: { sortOrder: "asc" },
//     include: {
//       products: {
//         where: { isActive: true, inStock: true },
//         orderBy: { sortOrder: "asc" },
//         include: {
//           category: {
//             select: {
//               id: true,
//               name: true,
//               imageUrl: true,
//               icon: true,
//               bigCategory: {
//                 select: {
//                   imageUrl: true,
//                   icon: true,
//                 },
//               },
//             },
//           },
//         },
//       },
//       requirementFields: {
//         orderBy: { sortOrder: "asc" },
//       },
//     },
//   });
//   return serializeDecimals(data);
// }

// /** All active products (Level 3), optionally filtered by categoryId. */
// export async function getAllProducts(categoryId?: string) {
//   const where: { isActive: boolean; inStock: boolean; categoryId?: string } = {
//     isActive: true,
//     inStock: true,
//   };
//   if (categoryId) where.categoryId = categoryId;

//   const data = await prisma.product.findMany({
//     where,
//     orderBy: { sortOrder: "asc" },
//     include: {
//       category: {
//         select: {
//           id: true,
//           name: true,
//           imageUrl: true,
//           icon: true,
//           bigCategory: {
//             select: {
//               name: true,
//               imageUrl: true,
//               icon: true,
//             },
//           },
//         },
//       },
//     },
//   });
//   return serializeDecimals(data);
// }

// // ─────────────────────────────────────────────
// // User-owned data
// // ─────────────────────────────────────────────

// /** Recent orders for the logged-in user with items + payment info. */
// export async function getUserOrders(limit: number = 50) {
//   const user = await requireUserSession();

//   const data = await prisma.order.findMany({
//     where: { userId: user.id },
//     take: limit,
//     orderBy: { createdAt: "desc" },
//     include: {
//       items: {
//         include: {
//           product: {
//             select: { id: true, name: true, sellPriceEtb: true },
//           },
//         },
//       },
//       payment: true,
//     },
//   });
//   return serializeDecimals(data);
// }

// /** Toggle favourite: add if missing, remove if present. Returns updated list. */
// export async function toggleFavorite(productId: string) {
//   const user = await requireUserSession();

//   const existing = await prisma.favourite.findUnique({
//     where: { userId_productId: { userId: user.id, productId } },
//   });

//   if (existing) {
//     await prisma.favourite.delete({ where: { id: existing.id } });
//   } else {
//     await prisma.favourite.create({
//       data: { userId: user.id, productId },
//     });
//   }

//   const data = await prisma.favourite.findMany({
//     where: { userId: user.id },
//     orderBy: { createdAt: "desc" },
//     include: {
//       product: {
//         include: {
//           category: {
//             select: { name: true },
//           },
//         },
//       },
//     },
//   });
//   return serializeDecimals(data);
// }

// /** Favourite items for the logged-in user. */
// /** Favourite items for the logged-in user. */
// export async function getUserFavourites() {
//   const user = await requireUserSession();

//   const data = await prisma.favourite.findMany({
//     where: { userId: user.id },
//     orderBy: { createdAt: "desc" },
//     include: {
//       product: {
//         include: {
//           category: {
//             select: {
//               name: true,
//               imageUrl: true,
//               icon: true,
//               bigCategory: {
//                 select: { name: true, imageUrl: true, icon: true },
//               },
//             },
//           },
//         },
//       },
//     },
//   });
//   return serializeDecimals(data);
// }

// /** Payments linked to the logged-in user's orders. */
// export async function submitUserPayments() {
//   return
// }
// export async function getUserPayments() {
//   const user = await requireUserSession();

//   const data = await prisma.payment.findMany({
//     where: {
//       order: { userId: user.id },
//     },
//     orderBy: { createdAt: "desc" },
//     include: {
//       order: {
//         include: { items: { include: { product: { select: { name: true } } } } },
//       },
//     },
//   });
//   return serializeDecimals(data);
// }


// // ─────────────────────────────────────────────
// // Product requirements (for the verification form)
// // ─────────────────────────────────────────────

// export async function getProductRequirements(productId: string) {
//   await requireUserSession();

//   const product = await prisma.product.findFirst({
//     where: { id: productId, isActive: true, inStock: true },
//     select: {
//       id: true,
//       category: {
//         select: {
//           requirementFields: { orderBy: { sortOrder: "asc" } },
//         },
//       },
//     },
//   });

//   if (!product) return null;
//   return serializeDecimals(product.category.requirementFields);
// }

// export type ProductRequirement = NonNullable<
//   Awaited<ReturnType<typeof getProductRequirements>>
// >[number];

// // ─────────────────────────────────────────────
// // Step 1 — verify player via shop2topup
// // ─────────────────────────────────────────────

// const verifyPlayerSchema = z.object({
//   productId: z.string().min(1),
//   requirements: z.record(z.string(), z.string().min(1)),
// });

// export type VerifyPlayerResult =
//   | {
//     ok: true;
//     player: { id: string; name: string; region: string | null };
//   }
//   | { ok: false; error: string };

// export async function validatePlayerForProduct(
//   input: z.infer<typeof verifyPlayerSchema>,
// ): Promise<VerifyPlayerResult> {
//   await requireUserSession();

//   const parsed = verifyPlayerSchema.safeParse(input);
//   if (!parsed.success) return { ok: false, error: "Invalid form data." };

//   const product = await prisma.product.findFirst({
//     where: {
//       id: parsed.data.productId,
//       isActive: true,
//       inStock: true,
//     },
//     select: { providerItemId: true },
//   });

//   if (!product) return { ok: false, error: "Product unavailable." };
//   if (!product.providerItemId) {
//     return { ok: false, error: "This product cannot be verified online." };
//   }

//   try {
//     // Extract the primary ID from requirements. If it's numeric, convert to a number.
//     const rawId = parsed.data.requirements.player_id ?? Object.values(parsed.data.requirements)[0] ?? "";
//     const formattedPlayerId = /^\d+$/.test(rawId) ? Number(rawId) : rawId;

//     // Also ensure the requirements object has the numeric ID if the API expects it
//     const formattedRequirements = { ...parsed.data.requirements };
//     if (/^\d+$/.test(rawId)) {
//       formattedRequirements.player_id = formattedPlayerId as unknown as string;
//     }

//     const response = await validatePlayer({
//       sub_category_id: product.providerItemId,
//       player_id: formattedPlayerId,
//       requirements: formattedRequirements,
//     });

//     const player = (response as unknown as {
//       player?: { player_id: string; player_name: string; region?: string }
//     }).player;

//     if (!player) {
//       return { ok: false, error: "Player not found. Check your ID and server settings." };
//     }

//     return {
//       ok: true,
//       player: {
//         id: String(player.player_id),
//         name: player.player_name,
//         region: player.region ?? null,
//       },
//     };
//   } catch (err) {
//     return { ok: false, error: mapShopError(err) };
//   }
// }

// function mapShopError(err: unknown): string {
//   const code = (err as { code?: string })?.code;
//   switch (code) {
//     case "PLAYER_NOT_FOUND":
//       return "Player not found. Please double-check your ID.";
//     case "PLAYER_CHECK_UNAVAILABLE":
//       return "Player verification is temporarily unavailable. Try again shortly.";
//     case "REGION_MISMATCH":
//       return "The server/region you entered doesn't match this player.";
//     case "PRODUCT_UNAVAILABLE":
//     case "OUT_OF_STOCK":
//       return "This product is currently unavailable.";
//     case "INVALID_REQUIREMENTS":
//       return "Some required fields are missing or invalid.";
//     default:
//       return "Couldn't verify player. Please try again.";
//   }
// }

// // ─────────────────────────────────────────────
// // Step 2 — verify receipt + place order
// // ─────────────────────────────────────────────

// const placeOrderSchema = z.object({
//   productId: z.string().min(1),
//   quantity: z.number().int().min(1).max(99),
//   requirements: z.record(z.string(), z.string().min(1)),
//   receiptInput: z.string().min(5, "Please paste a receipt URL or reference."),
//   playerName: z.string().optional(),
//   playerRegion: z.string().optional(),
// });

// export type PlaceOrderResult =
//   | {
//     ok: true;
//     orderId: string;
//     reference: string;
//     warning?: "REVIEW";
//   }
//   | { ok: false; error: string; code?: string };

// export async function placeOrderWithVerifiedPayment(
//   input: z.infer<typeof placeOrderSchema>,
// ): Promise<PlaceOrderResult> {
//   const user = await requireUserSession();

//   const parsed = placeOrderSchema.safeParse(input);
//   if (!parsed.success) {
//     return {
//       ok: false,
//       error: parsed.error.issues[0]?.message ?? "Invalid input.",
//     };
//   }
//   const { productId, quantity, requirements, receiptInput } = parsed.data;

//   // ── Load product ──
//   const product = await prisma.product.findFirst({
//     where: { id: productId, isActive: true, inStock: true },
//     include: { category: { include: { bigCategory: true } } },
//   });
//   if (!product) return { ok: false, error: "Product unavailable." };
//   if (!product.providerItemId) {
//     return { ok: false, error: "This product cannot be fulfilled online." };
//   }

//   const totalAmount = product.sellPriceEtb.mul(quantity);
//   const totalNum = Number(totalAmount);

//   // ── Verify receipt via links.et ──
//   let verifyResult: Awaited<ReturnType<typeof verifyReceipt>>;
//   try {
//     const isUrl = /^https?:\/\//i.test(receiptInput.trim());
//     verifyResult = await verifyReceipt(
//       isUrl
//         ? { url: receiptInput.trim(), waitMs: 20_000 }
//         : { reference: receiptInput.trim(), waitMs: 20_000 },
//     );
//   } catch (err) {
//     if (err instanceof LinksEtError) {
//       return { ok: false, error: mapLinksError(err), code: err.code };
//     }
//     return { ok: false, error: "Couldn't verify receipt. Try again." };
//   }

//   if ("processingStatus" in verifyResult) {
//     return {
//       ok: false,
//       code: "PENDING",
//       error: "Verification is still running. Try again in a moment.",
//     };
//   }

//   // ── Extract amount + reference ──
//   const extracted = extractReceipt(verifyResult.receipt);
//   if (!extracted) {
//     return {
//       ok: false,
//       error: "We couldn't read the amount and reference from that receipt.",
//     };
//   }

//   if (extracted.amount < totalNum - 0.01) {
//     return {
//       ok: false,
//       error: `Receipt is for ${extracted.amount.toFixed(2)} ETB, but ${totalNum.toFixed(2)} ETB is required.`,
//     };
//   }

//   // ── Check duplicate ──
//   const existing = await prisma.payment.findUnique({
//     where: { receiptReference: extracted.reference },
//   });
//   if (existing) {
//     return { ok: false, error: "This receipt has already been used." };
//   }

//   // ── Create order + payment (local) ──
//   const orderReference = `ORD-${Date.now().toString(36).toUpperCase()}-${Math.random()
//     .toString(36)
//     .slice(2, 6)
//     .toUpperCase()}`;
//   const providerOrderId = crypto.randomUUID();

//   let order: { id: string; reference: string; itemId: string };
//   try {
//     const created = await prisma.order.create({
//       data: {
//         reference: orderReference,
//         userId: user.id,
//         status: "PAID",
//         totalAmountEtb: totalAmount,
//         items: {
//           create: {
//             productId: product.id,
//             productName: product.name,
//             categoryName: product.category.name,
//             bigCategoryName: product.category.bigCategory.name,
//             playerId:
//               requirements.player_id ??
//               Object.values(requirements)[0] ??
//               null,
//             serverId: requirements.server ?? null,
//             requirements,
//             playerName: parsed.data.playerName ?? null,
//             playerRegion: parsed.data.playerRegion ?? null,
//             quantity,
//             unitPriceEtb: product.sellPriceEtb,
//             providerOrderId,
//             expectedUnitPriceUsd: product.providerPriceUsd ?? null,
//           },
//         },
//         payment: {
//           create: {
//             amountEtb: totalAmount,
//             receiptReference: extracted.reference,
//             status: "VERIFIED",
//             verifiedAt: new Date(),
//             providerRaw: verifyResult.receipt as unknown as object,
//           },
//         },
//       },
//       include: { items: true },
//     });
//     order = {
//       id: created.id,
//       reference: created.reference,
//       itemId: created.items[0]!.id,
//     };
//   } catch (err) {
//     // Unique constraint on receiptReference
//     const msg = err instanceof Error ? err.message : "";
//     if (msg.includes("receiptReference") || msg.includes("Unique")) {
//       return { ok: false, error: "This receipt has already been used." };
//     }
//     return { ok: false, error: "Couldn't create order. Please try again." };
//   }

//   // ── Create provider order (outside transaction — idempotent by providerOrderId) ──
//   try {
//     const providerResponse = await createShopOrder({
//       order_id: providerOrderId,
//       sub_category_id: product.providerItemId,
//       quantity,
//       requirements,
//       expected_unit_price: product.providerPriceUsd?.toString(),
//     });

//     const providerOrder = (providerResponse as unknown as { order?: unknown })
//       .order;

//     await prisma.orderItem.update({
//       where: { id: order.itemId },
//       data: {
//         providerStatus: "PENDING",
//         providerResponse: (providerOrder as object) ?? undefined,
//       },
//     });

//     await prisma.order.update({
//       where: { id: order.id },
//       data: { status: "PROCESSING" },
//     });

//     revalidatePath("/orders");
//     revalidatePath("/payments");
//     return { ok: true, orderId: order.id, reference: order.reference };
//   } catch (err) {
//     // Provider failed after payment was captured — mark for manual review.
//     // The webhook or a manual reconciler will retry with the same
//     // providerOrderId (which is persisted as the idempotency key).
//     await prisma.order.update({
//       where: { id: order.id },
//       data: { status: "MANUAL_REVIEW" },
//     });
//     await prisma.orderItem.update({
//       where: { id: order.itemId },
//       data: {
//         providerResponse: { error: String(err) } as unknown as object,
//       },
//     });

//     revalidatePath("/orders");
//     revalidatePath("/payments");
//     return {
//       ok: true,
//       orderId: order.id,
//       reference: order.reference,
//       warning: "REVIEW",
//     };
//   }
// }

// // ─────────────────────────────────────────────
// // Helpers
// // ─────────────────────────────────────────────

// function mapLinksError(err: LinksEtError): string {
//   switch (err.code) {
//     case "invalid_key":
//     case "revoked_key":
//     case "missing_key":
//       return "Payment verification is unavailable. Please contact support.";
//     case "not_an_image":
//       return "That doesn't look like a receipt image.";
//     case "quota_exceeded":
//     case "image_cap_reached":
//     case "ocr_daily_cap_reached":
//       return "Daily verification limit reached. Please try again tomorrow.";
//     case "rate_limited":
//       return "Too many requests. Please wait a moment and retry.";
//     default:
//       if (err.httpStatus === 400) {
//         return "Couldn't fetch the receipt. Check the URL and try again.";
//       }
//       return "Couldn't verify receipt. Please try again.";
//   }
// }

// /**
//  * Extracts a numeric ETB amount and a stable reference string from a
//  * links.et `Receipt` payload. Field names vary per provider (telebirr,
//  * CBE, Awash, Dashen, BOA, Siinqee), so we try the most common ones.
//  */
// function extractReceipt(
//   receipt: Receipt,
// ): { amount: number; reference: string } | null {
//   const r = receipt as Record<string, unknown>;

//   const amountCandidates = [
//     "amount",
//     "total_amount",
//     "transaction_amount",
//     "transferred_amount",
//     "paid_amount",
//     "value",
//   ];
//   let amount = NaN;
//   for (const key of amountCandidates) {
//     const v = r[key];
//     if (typeof v === "number" && !Number.isNaN(v)) {
//       amount = v;
//       break;
//     }
//     if (typeof v === "string") {
//       const n = Number(v.replace(/[^0-9.]/g, ""));
//       if (!Number.isNaN(n) && n > 0) {
//         amount = n;
//         break;
//       }
//     }
//   }

//   const referenceCandidates = [
//     "transaction_reference",
//     "transaction_id",
//     "transaction_number",
//     "reference",
//     "reference_no",
//     "reference_number",
//     "receipt_no",
//     "receipt_number",
//     "txn_id",
//     "txn_ref",
//     "id",
//   ];
//   let reference = "";
//   for (const key of referenceCandidates) {
//     const v = r[key];
//     if (typeof v === "string" && v.trim().length >= 4) {
//       reference = v.trim();
//       break;
//     }
//   }

//   if (Number.isNaN(amount) || !reference) return null;
//   return { amount, reference };
// }



// // Add these imports at the top
// import {
//   checkGameId,
//   validateFreeFireMenaPlayer,
//   type VolseverGameData,
// } from "@/lib/volsever";

// // ... existing imports ...

// // ─────────────────────────────────────────────
// // Helper: Map category name to Volsever slug
// // ─────────────────────────────────────────────
// function getVolseverSlug(categoryName: string): string {
//   const normalized = categoryName.toLowerCase().trim();
//   if (normalized.includes("free fire")) return "free-fire-mena";
//   if (normalized.includes("mobile legends")) return "mobile-legends-id";
//   if (normalized.includes("pubg")) return "pubg-mobile";
//   if (normalized.includes("blood strike")) return "blood-strike";
//   // Fallback: replace spaces with hyphens
//   return normalized.replace(/\s+/g, "-");
// }

// // ─────────────────────────────────────────────
// // Step 1 — verify player (Volsever first, fallback to shop2topup)
// // ─────────────────────────────────────────────
// const verifyPlayerSchema = z.object({
//   productId: z.string().min(1),
//   requirements: z.record(z.string(), z.string().min(1)),
// });

// export type VerifyPlayerResult =
//   | {
//     ok: true;
//     player: { id: string; name: string; region: string | null };
//   }
//   | { ok: false; error: string };

// export async function validatePlayerForProduct(
//   input: z.infer<typeof verifyPlayerSchema>,
// ): Promise<VerifyPlayerResult> {
//   await requireUserSession();

//   const parsed = verifyPlayerSchema.safeParse(input);
//   if (!parsed.success) return { ok: false, error: "Invalid form data." };

//   const product = await prisma.product.findFirst({
//     where: {
//       id: parsed.data.productId,
//       isActive: true,
//       inStock: true,
//     },
//     include: {
//       category: true, // Need category name for Volsever slug
//     },
//   });

//   if (!product) return { ok: false, error: "Product unavailable." };

//   const rawPlayerId =
//     parsed.data.requirements.player_id ??
//     Object.values(parsed.data.requirements)[0] ??
//     "";
//   if (!rawPlayerId) return { ok: false, error: "Player ID is required." };

//   const zone =
//     parsed.data.requirements.zone_id ??
//     parsed.data.requirements.server ??
//     parsed.data.requirements.zone;

//   // ── 1. Try Volsever (Primary) ──
//   try {
//     let volseverData: VolseverGameData | null = null;

//     if (product.category.name.toLowerCase().includes("free fire")) {
//       volseverData = await validateFreeFireMenaPlayer(rawPlayerId);
//     } else {
//       const slug = getVolseverSlug(product.category.name);
//       volseverData = await checkGameId(slug, rawPlayerId, { zone });
//     }

//     if (volseverData && volseverData.username) {
//       return {
//         ok: true,
//         player: {
//           id: String(volseverData.user_id),
//           name: volseverData.username,
//           region: volseverData.region ?? volseverData.zone ?? null,
//         },
//       };
//     }
//     // If Volsever returns no username, fall through to shop2topup
//     console.warn("Volsever returned no username, trying shop2topup...");
//   } catch (err) {
//     console.error("Volsever validation failed, falling back to shop2topup:", err);
//     // Fall through to shop2topup
//   }

//   // ── 2. Fallback to shop2topup ──
//   if (!product.providerItemId) {
//     return { ok: false, error: "This product cannot be verified online." };
//   }

//   try {
//     const formattedPlayerId = /^\d+$/.test(rawPlayerId)
//       ? Number(rawPlayerId)
//       : rawPlayerId;
//     const formattedRequirements = { ...parsed.data.requirements };
//     if (/^\d+$/.test(rawPlayerId)) {
//       formattedRequirements.player_id = String(formattedPlayerId);
//     }

//     const response = await validatePlayer({
//       sub_category_id: product.providerItemId,
//       player_id: formattedPlayerId,
//       requirements: formattedRequirements,
//     });

//     const player = (
//       response as unknown as {
//         player?: { player_id: string; player_name: string; region?: string };
//       }
//     ).player;

//     if (!player) {
//       return { ok: false, error: "Player not found. Check your details." };
//     }

//     return {
//       ok: true,
//       player: {
//         id: String(player.player_id),
//         name: player.player_name,
//         region: player.region ?? null,
//       },
//     };
//   } catch (err) {
//     return { ok: false, error: mapShopError(err) };
//   }
// }
"use server";

import prisma from "@/lib/prisma";
import { getUser } from "@/lib/auth/get-user";
import { serializeDecimals } from "@/lib/utils";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { verifyReceipt, LinksEtError, type Receipt } from "@/lib/payment";
import { validatePlayer, createOrder as createShopOrder } from "@/lib/shop2topup";
import {
  checkGameId,
  validateFreeFireMenaPlayer,
  type VolseverGameData,
} from "@/lib/volsever";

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
// Step 1 — verify player (Volsever first, fallback to shop2topup)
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

function getVolseverSlug(categoryName: string): string {
  const normalized = categoryName.toLowerCase().trim();
  if (normalized.includes("free fire")) return "free-fire-mena";
  if (normalized.includes("mobile legends")) return "mobile-legends-id";
  if (normalized.includes("pubg")) return "pubg-mobile";
  if (normalized.includes("blood strike")) return "blood-strike";
  // Fallback: replace spaces with hyphens
  return normalized.replace(/\s+/g, "-");
}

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
    include: {
      category: true, // Need category name for Volsever slug
    },
  });

  if (!product) return { ok: false, error: "Product unavailable." };

  const rawPlayerId =
    parsed.data.requirements.player_id ??
    Object.values(parsed.data.requirements)[0] ??
    "";
  if (!rawPlayerId) return { ok: false, error: "Player ID is required." };

  const zone =
    parsed.data.requirements.zone_id ??
    parsed.data.requirements.server ??
    parsed.data.requirements.zone;

  // ── 1. Try Volsever (Primary) ──
  try {
    let volseverData: VolseverGameData | null = null;

    if (product.category.name.toLowerCase().includes("free fire")) {
      volseverData = await validateFreeFireMenaPlayer(rawPlayerId);
    } else {
      const slug = getVolseverSlug(product.category.name);
      volseverData = await checkGameId(slug, rawPlayerId, { zone });
    }

    if (volseverData && volseverData.username) {
      return {
        ok: true,
        player: {
          id: String(volseverData.user_id),
          name: volseverData.username,
          region: volseverData.region ?? volseverData.zone ?? null,
        },
      };
    }
    // If Volsever returns no username, fall through to shop2topup
    console.warn("Volsever returned no username, trying shop2topup...");
  } catch (err) {
    console.error("Volsever validation failed, falling back to shop2topup:", err);
    // Fall through to shop2topup
  }

  // ── 2. Fallback to shop2topup ──
  if (!product.providerItemId) {
    return { ok: false, error: "This product cannot be verified online." };
  }

  try {
    const formattedPlayerId = /^\d+$/.test(rawPlayerId)
      ? Number(rawPlayerId)
      : rawPlayerId;
    const formattedRequirements = { ...parsed.data.requirements };
    if (/^\d+$/.test(rawPlayerId)) {
      formattedRequirements.player_id = String(formattedPlayerId);
    }

    const response = await validatePlayer({
      sub_category_id: product.providerItemId,
      player_id: formattedPlayerId,
      requirements: formattedRequirements,
    });

    const player = (
      response as unknown as {
        player?: { player_id: string; player_name: string; region?: string };
      }
    ).player;

    if (!player) {
      return { ok: false, error: "Player not found. Check your details." };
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
  switch (code) {
    case "PLAYER_NOT_FOUND":
      return "Player not found. Please double-check your ID.";
    case "PLAYER_CHECK_UNAVAILABLE":
      return "Player verification is temporarily unavailable. Try again shortly.";
    case "REGION_MISMATCH":
      return "The server/region you entered doesn't match this player.";
    case "PRODUCT_UNAVAILABLE":
    case "OUT_OF_STOCK":
      return "This product is currently unavailable.";
    case "INVALID_REQUIREMENTS":
      return "Some required fields are missing or invalid.";
    default:
      return "Couldn't verify player. Please try again.";
  }
}

// ─────────────────────────────────────────────
// Step 2 — verify receipt + place order
// ─────────────────────────────────────────────

const placeOrderSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().min(1).max(99),
  requirements: z.record(z.string(), z.string().min(1)),
  receiptInput: z.string().min(5, "Please paste a receipt URL or reference."),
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

  // ── Verify receipt via links.et ──
  let verifyResult: Awaited<ReturnType<typeof verifyReceipt>>;
  try {
    const isUrl = /^https?:\/\//i.test(receiptInput.trim());
    verifyResult = await verifyReceipt(
      isUrl
        ? { url: receiptInput.trim(), waitMs: 20_000 }
        : { reference: receiptInput.trim(), waitMs: 20_000 },
    );
  } catch (err) {
    if (err instanceof LinksEtError) {
      return { ok: false, error: mapLinksError(err), code: err.code };
    }
    return { ok: false, error: "Couldn't verify receipt. Try again." };
  }

  if ("processingStatus" in verifyResult) {
    return {
      ok: false,
      code: "PENDING",
      error: "Verification is still running. Try again in a moment.",
    };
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
            playerId:
              requirements.player_id ??
              Object.values(requirements)[0] ??
              null,
            serverId: requirements.server ?? null,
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
    // Unique constraint on receiptReference
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("receiptReference") || msg.includes("Unique")) {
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
        return "Couldn't fetch the receipt. Check the URL and try again.";
      }
      return "Couldn't verify receipt. Please try again.";
  }
}

/**
 * Extracts a numeric ETB amount and a stable reference string from a
 * links.et `Receipt` payload. Field names vary per provider.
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
  ];
  let amount = NaN;
  for (const key of amountCandidates) {
    const v = r[key];
    if (typeof v === "number" && !Number.isNaN(v)) {
      amount = v;
      break;
    }
    if (typeof v === "string") {
      const n = Number(v.replace(/[^0-9.]/g, ""));
      if (!Number.isNaN(n) && n > 0) {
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
  ];
  let reference = "";
  for (const key of referenceCandidates) {
    const v = r[key];
    if (typeof v === "string" && v.trim().length >= 4) {
      reference = v.trim();
      break;
    }
  }

  if (Number.isNaN(amount) || !reference) return null;
  return { amount, reference };
}