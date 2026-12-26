// import "dotenv/config";
// // import prisma from "@/lib/prisma";
// // import {
// //   getBigCategories,
// //   getCategories,
// //   getSubCategories,
// //   getCategoryRequirements,
// // } from "@/lib/shop2topup";
// // import { RequirementDataType } from "@/generated/prisma/enums";

// // // ── Configuration ────────────────────────────────────────
// // // Only Roblox Robux (provider ID 1042) is seeded.
// // const TARGET_BIG_CATEGORY_IDS = [1042];

// // // Only these category provider IDs are seeded under the big category.
// // // Note: the request mentioned "only 1 category with id 7119 and 2740" —
// // // both are included here. If only one should be seeded, remove the other.
// // const TARGET_CATEGORY_IDS = [7119, 2740];

// // // 1 USD = 200 ETB (hardcoded per project policy — swap for a live rate source later)
// // const USD_TO_ETB = 200;

// // function usdToEtb(usd: number): number {
// //   return Math.round(usd * USD_TO_ETB * 100) / 100;
// // }

// // // ── Raw API shapes ───────────────────────────────────────
// // interface RawBigCategory {
// //   id: number;
// //   name: string;
// //   description?: string | null;
// //   image_url?: string | null;
// // }

// // interface RawCategory {
// //   id: number;
// //   name: string;
// //   description?: string | null;
// //   image_url?: string | null;
// // }

// // interface RawSubCategory {
// //   item_id: number;
// //   name: string;
// //   description?: string | null;
// //   price: string;
// //   in_stock: boolean;
// //   product_type: "topup" | "voucher";
// // }

// // interface RawRequirementField {
// //   field_name: string;
// //   data_type: "text" | "number" | "single_select" | "multi_select";
// //   placeholder?: string | null;
// //   select_options?: string[] | null;
// // }

// // function extractArray<T>(res: unknown, key: string): T[] {
// //   const obj = res as Record<string, unknown> | null | undefined;
// //   if (!obj) return [];

// //   if (Array.isArray(obj[key])) return obj[key] as T[];
// //   if (Array.isArray(obj.data)) return obj.data as T[];

// //   const data = obj.data as Record<string, unknown> | undefined;
// //   if (data && Array.isArray(data[key])) return data[key] as T[];

// //   return [];
// // }

// // function mapRequirementDataType(
// //   dataType: RawRequirementField["data_type"],
// // ): RequirementDataType {
// //   switch (dataType) {
// //     case "text":
// //       return RequirementDataType.TEXT;
// //     case "number":
// //       return RequirementDataType.NUMBER;
// //     case "single_select":
// //       return RequirementDataType.SINGLE_SELECT;
// //     case "multi_select":
// //       return RequirementDataType.MULTI_SELECT;
// //     default:
// //       return RequirementDataType.TEXT;
// //   }
// // }

// // const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// // async function seedRequirementFields(
// //   categoryDbId: string,
// //   providerCategoryId: number,
// // ) {
// //   try {
// //     const res = await getCategoryRequirements(providerCategoryId);
// //     const requirements = extractArray<RawRequirementField>(res, "requirements");

// //     for (let i = 0; i < requirements.length; i++) {
// //       const field = requirements[i];
// //       await prisma.requirementField.upsert({
// //         where: {
// //           categoryId_fieldName: {
// //             categoryId: categoryDbId,
// //             fieldName: field.field_name,
// //           },
// //         },
// //         create: {
// //           categoryId: categoryDbId,
// //           fieldName: field.field_name,
// //           dataType: mapRequirementDataType(field.data_type),
// //           placeholder: field.placeholder ?? null,
// //           selectOptions: field.select_options ?? undefined,
// //           sortOrder: i,
// //         },
// //         update: {
// //           dataType: mapRequirementDataType(field.data_type),
// //           placeholder: field.placeholder ?? null,
// //           selectOptions: field.select_options ?? undefined,
// //           sortOrder: i,
// //         },
// //       });
// //     }

// //     return requirements.length;
// //   } catch (err) {
// //     console.warn(
// //       `    ! requirements fetch failed for category ${providerCategoryId}: ${err instanceof Error ? err.message : String(err)
// //       }`,
// //     );
// //     return 0;
// //   }
// // }

// // async function seedProducts(
// //   categoryDbId: string,
// //   providerCategoryId: number,
// // ) {
// //   const res = await getSubCategories(providerCategoryId);
// //   const subcategories = extractArray<RawSubCategory>(res, "subcategories");

// //   let count = 0;
// //   for (let i = 0; i < subcategories.length; i++) {
// //     const sub = subcategories[i];
// //     const providerPriceUsd = Number(sub.price);

// //     if (!Number.isFinite(providerPriceUsd)) {
// //       console.warn(
// //         `    ! Skipping product ${sub.item_id}: invalid price "${sub.price}"`,
// //       );
// //       continue;
// //     }

// //     await prisma.product.upsert({
// //       where: { providerItemId: sub.item_id },
// //       create: {
// //         categoryId: categoryDbId,
// //         providerItemId: sub.item_id,
// //         name: sub.name,
// //         description: sub.description ?? null,
// //         productType: sub.product_type === "voucher" ? "VOUCHER" : "TOPUP",
// //         providerPriceUsd,
// //         priceUpdatedAt: new Date(),
// //         sellPriceEtb: usdToEtb(providerPriceUsd),
// //         inStock: sub.in_stock,
// //         sortOrder: i,
// //         providerResponse: sub as unknown as object,
// //         lastSyncedAt: new Date(),
// //       },
// //       update: {
// //         categoryId: categoryDbId,
// //         name: sub.name,
// //         description: sub.description ?? null,
// //         productType: sub.product_type === "voucher" ? "VOUCHER" : "TOPUP",
// //         providerPriceUsd,
// //         priceUpdatedAt: new Date(),
// //         sellPriceEtb: usdToEtb(providerPriceUsd),
// //         inStock: sub.in_stock,
// //         sortOrder: i,
// //         providerResponse: sub as unknown as object,
// //         lastSyncedAt: new Date(),
// //       },
// //     });
// //     count++;
// //   }

// //   return count;
// // }

// // async function seedCategory(
// //   bigCategoryDbId: string,
// //   category: RawCategory,
// //   sortOrder: number,
// // ) {
// //   const categoryRow = await prisma.category.upsert({
// //     where: { providerId: category.id },
// //     create: {
// //       providerId: category.id,
// //       bigCategoryId: bigCategoryDbId,
// //       name: category.name,
// //       description: category.description ?? null,
// //       imageUrl: category.image_url ?? null,
// //       sortOrder,
// //       lastSyncedAt: new Date(),
// //     },
// //     update: {
// //       name: category.name,
// //       description: category.description ?? null,
// //       imageUrl: category.image_url ?? null,
// //       bigCategoryId: bigCategoryDbId,
// //       sortOrder,
// //       lastSyncedAt: new Date(),
// //     },
// //   });

// //   const [reqCount, productCount] = await Promise.all([
// //     seedRequirementFields(categoryRow.id, category.id),
// //     seedProducts(categoryRow.id, category.id),
// //   ]);

// //   console.log(
// //     `  - Category "${category.name}" (id ${category.id}): ${productCount} products, ${reqCount} requirement fields`,
// //   );
// // }

// // async function seedBigCategory(
// //   bigCategory: RawBigCategory,
// //   sortOrder: number,
// // ) {
// //   const bigCategoryRow = await prisma.bigCategory.upsert({
// //     where: { providerId: bigCategory.id },
// //     create: {
// //       providerId: bigCategory.id,
// //       name: bigCategory.name,
// //       description: bigCategory.description ?? null,
// //       imageUrl: bigCategory.image_url ?? null,
// //       sortOrder,
// //       lastSyncedAt: new Date(),
// //     },
// //     update: {
// //       name: bigCategory.name,
// //       description: bigCategory.description ?? null,
// //       imageUrl: bigCategory.image_url ?? null,
// //       sortOrder,
// //       lastSyncedAt: new Date(),
// //     },
// //   });

// //   console.log(`BigCategory "${bigCategory.name}" (id ${bigCategory.id})`);

// //   const categoriesRes = await getCategories({
// //     bigCategoryId: bigCategory.id,
// //     forUI: true,
// //   });
// //   const allCategories = extractArray<RawCategory>(categoriesRes, "categories");

// //   console.log(`  fetched ${allCategories.length} categories total`);

// //   // Restrict to the target category provider IDs only.
// //   const categories = allCategories.filter((c) =>
// //     TARGET_CATEGORY_IDS.includes(Number(c.id)),
// //   );

// //   const foundIds = new Set(categories.map((c) => Number(c.id)));
// //   for (const id of TARGET_CATEGORY_IDS) {
// //     if (!foundIds.has(id)) {
// //       console.warn(
// //         `  ! Category ${id} was not found under big category ${bigCategory.id}.`,
// //       );
// //     }
// //   }

// //   console.log(
// //     `  seeding ${categories.length} of ${TARGET_CATEGORY_IDS.length} target categories: ${categories.map((c) => `${c.name} (${c.id})`).join(", ") || "(none)"
// //     }`,
// //   );

// //   for (let i = 0; i < categories.length; i++) {
// //     await seedCategory(bigCategoryRow.id, categories[i], i);
// //     await sleep(150);
// //   }
// // }

// // async function main() {
// //   console.log(
// //     `Fetching big categories from shop2topup (filtered to ${TARGET_BIG_CATEGORY_IDS.join(", ")})...`,
// //   );

// //   const rawRes = await getBigCategories(true);
// //   const allBigCategories = extractArray<RawBigCategory>(
// //     rawRes,
// //     "big_categories",
// //   );

// //   const bigCategories = allBigCategories.filter((bc) =>
// //     TARGET_BIG_CATEGORY_IDS.includes(Number(bc.id)),
// //   );

// //   const foundIds = new Set(bigCategories.map((bc) => Number(bc.id)));
// //   for (const id of TARGET_BIG_CATEGORY_IDS) {
// //     if (!foundIds.has(id)) {
// //       console.warn(`  ! Big category ${id} was not returned by the API.`);
// //     }
// //   }

// //   console.log(
// //     `Found ${bigCategories.length} of ${TARGET_BIG_CATEGORY_IDS.length} target big categories: ${bigCategories.map((bc) => `${bc.name} (${bc.id})`).join(", ") || "(none)"
// //     }`,
// //   );

// //   if (bigCategories.length === 0) {
// //     console.warn("No matching big categories found. Nothing to seed.");
// //     return;
// //   }

// //   for (let i = 0; i < bigCategories.length; i++) {
// //     await seedBigCategory(bigCategories[i], i);
// //     await sleep(150);
// //   }

// //   console.log("Seed complete.");
// // }

// // main()
// //   .catch((err) => {
// //     console.error("Seed failed:", err);
// //     process.exitCode = 1;
// //   })
// //   .finally(async () => {
// //     await prisma.$disconnect();
// //   });


// // prisma/seed.ts



// // ── Your catalog data ──
// // prisma/seed.ts
// import { PrismaClient, Prisma } from "@/generated/prisma/client";
// import { PrismaPg } from "@prisma/adapter-pg";

// const adapter = new PrismaPg({
//   connectionString: process.env.DATABASE_URL!,
// });

// const globalForPrisma = global as unknown as {
//   prisma: PrismaClient;
// };

// const prisma =
//   globalForPrisma.prisma ||
//   new PrismaClient({
//     adapter,
//   });

// const PRICE_MARKUP_ETB = 20;

// const manualCatalog = [
//   {
//     name: "Digital Products",
//     description: "Games, gaming currencies, passes, and digital services.",
//     icon: "🎮",
//     sortOrder: 1,
//     categories: [
//       {
//         name: "Mobile Legends",
//         description: "Mobile Legends diamonds and passes.",
//         icon: "💎",
//         sortOrder: 1,
//         products: [
//           { name: "86 Diamonds", sellPriceEtb: "450" },
//           { name: "172 Diamonds", sellPriceEtb: "770" },
//           { name: "514 Diamonds", sellPriceEtb: "1630" },
//           { name: "1,050 Diamonds", sellPriceEtb: "3250" },
//           { name: "2,539 Diamonds", sellPriceEtb: "6950" },
//           { name: "3,688 Diamonds", sellPriceEtb: "9550" },
//           { name: "5,532 Diamonds", sellPriceEtb: "16000" },
//           { name: "12,976 Diamonds", sellPriceEtb: "35500" },
//           { name: "18,576 Diamonds", sellPriceEtb: "49000" },
//           { name: "Weekly Diamond Pass", sellPriceEtb: "450" },
//           { name: "Weekly Diamond Pass 2x", sellPriceEtb: "850" },
//           { name: "Weekly Diamond Pass 3x", sellPriceEtb: "1150" },
//           { name: "Weekly Diamond Pass 4x", sellPriceEtb: "1650" },
//           { name: "Twilight Pass", sellPriceEtb: "1900" },
//         ],
//       },
//       {
//         name: "FC Mobile",
//         description: "FC Mobile points and Star Pass.",
//         icon: "⚽",
//         sortOrder: 2,
//         products: [
//           { name: "80 FC Points (40 + 40)", sellPriceEtb: "250" },
//           { name: "200 FC Points (100 + 100)", sellPriceEtb: "360" },
//           { name: "1,000 FC Points (500 + 500)", sellPriceEtb: "1800" },
//           { name: "2,000 FC Points (1,000 + 1,000)", sellPriceEtb: "2900" },
//           { name: "4,000 FC Points (2,000 + 2,000)", sellPriceEtb: "4700" },
//           { name: "FC Mobile Star Pass", sellPriceEtb: "2500" },
//         ],
//       },
//       {
//         name: "Call of Duty Mobile",
//         description: "Call of Duty Mobile CP top-ups.",
//         icon: "🔫",
//         sortOrder: 3,
//         products: [
//           { name: "80 CP", sellPriceEtb: "240" },
//           { name: "420 CP", sellPriceEtb: "900" },
//           { name: "880 CP", sellPriceEtb: "1750" },
//           { name: "5,040 CP", sellPriceEtb: "7000" },
//           { name: "10,020 CP", sellPriceEtb: "13900" },
//         ],
//       },
//       {
//         name: "eFootball",
//         description: "eFootball coins and special managers.",
//         icon: "⚽",
//         sortOrder: 4,
//         products: [
//           { name: "130 Coins", sellPriceEtb: "350" },
//           { name: "300 Coins", sellPriceEtb: "690" },
//           { name: "550 Coins", sellPriceEtb: "1090" },
//           { name: "750 Coins", sellPriceEtb: "1470" },
//           { name: "1,040 Coins", sellPriceEtb: "1870" },
//           { name: "2,130 Coins", sellPriceEtb: "3550" },
//           { name: "3,250 Coins", sellPriceEtb: "5200" },
//           { name: "5,700 Coins", sellPriceEtb: "8150" },
//           { name: "12,800 Coins", sellPriceEtb: "0", isActive: false },
//           { name: "Mourinho Manager (+150)", sellPriceEtb: "950" },
//           { name: "Silverstre Manager (+50)", sellPriceEtb: "299" },
//           { name: "Van Nistelrooy Manager (+100)", sellPriceEtb: "600" },
//         ],
//       },
//       {
//         name: "TikTok",
//         description: "TikTok coins. Account login is required.",
//         icon: "🎵",
//         sortOrder: 5,
//         products: [
//           { name: "30 TikTok Coins", sellPriceEtb: "160" },
//           { name: "50 TikTok Coins", sellPriceEtb: "190" },
//           { name: "60 TikTok Coins", sellPriceEtb: "240" },
//           { name: "100 TikTok Coins", sellPriceEtb: "340" },
//           { name: "200 TikTok Coins", sellPriceEtb: "560" },
//           { name: "300 TikTok Coins", sellPriceEtb: "760" },
//           { name: "500 TikTok Coins", sellPriceEtb: "1320" },
//           { name: "700 TikTok Coins", sellPriceEtb: "2000" },
//           { name: "1,000 TikTok Coins", sellPriceEtb: "2820" },
//           { name: "2,000 TikTok Coins", sellPriceEtb: "5100" },
//           { name: "3,000 TikTok Coins", sellPriceEtb: "6550" },
//         ],
//       },
//     ],
//   },
// ];

// /// Finds an existing node by (name, parentId) so the seed is safe to re-run,
// /// or creates it. Swap for a real `upsert` once you add @@unique([parentId, name]).
// async function upsertManualProduct(data: {
//   name: string;
//   description?: string;
//   icon?: string;
//   sortOrder: number;
//   isCategory: boolean;
//   isActive?: boolean;
//   priceEtb?: Prisma.Decimal;
//   parentId: string | null;
// }) {
//   const existing = await prisma.manualProduct.findFirst({
//     where: { name: data.name, parentId: data.parentId },
//   });

//   const payload = {
//     name: data.name,
//     description: data.description ?? null,
//     icon: data.icon ?? null,
//     emojiId: null, // filled in later via the admin UI
//     imageUrl: null, // filled in later via the admin UI
//     sortOrder: data.sortOrder,
//     isCategory: data.isCategory,
//     isActive: data.isActive ?? true,
//     priceEtb: data.priceEtb ?? new Prisma.Decimal(0),
//     parentId: data.parentId,
//   };

//   if (existing) {
//     return prisma.manualProduct.update({ where: { id: existing.id }, data: payload });
//   }
//   return prisma.manualProduct.create({ data: payload });
// }

// async function main() {
//   for (const [topIndex, top] of manualCatalog.entries()) {
//     const topNode = await upsertManualProduct({
//       name: top.name,
//       description: top.description,
//       icon: top.icon,
//       sortOrder: top.sortOrder ?? topIndex + 1,
//       isCategory: true,
//       parentId: null,
//     });

//     for (const [catIndex, category] of top.categories.entries()) {
//       const categoryNode = await upsertManualProduct({
//         name: category.name,
//         description: category.description,
//         icon: category.icon,
//         sortOrder: category.sortOrder ?? catIndex + 1,
//         isCategory: true,
//         parentId: topNode.id,
//       });

//       for (const [prodIndex, product] of category.products.entries()) {
//         const basePrice = new Prisma.Decimal(product.sellPriceEtb);
//         const finalPrice = basePrice.add(PRICE_MARKUP_ETB);

//         await upsertManualProduct({
//           name: product.name,
//           icon: category.icon, // leaf products inherit their category's icon
//           sortOrder: prodIndex + 1,
//           isCategory: false,
//           isActive: product.isActive ?? true,
//           priceEtb: finalPrice,
//           parentId: categoryNode.id,
//         });
//       }
//     }
//   }

//   console.log("Manual catalog seeded.");
// }

// main()
//   .catch((e) => {
//     console.error(e);
//     process.exit(1);
//   })
//   .finally(async () => {
//     await prisma.$disconnect();
//   });


// prisma/seed.ts
import "dotenv/config";
import { PrismaClient, Prisma } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});

const globalForPrisma = global as unknown as {
  prisma: PrismaClient;
};

const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    adapter,
  });

const PRICE_MARKUP_ETB = 20;

// ── Each entry here is now a MAIN (top-level) category ──
const manualCatalog = [
  {
    name: "Mobile Legends",
    description: "Mobile Legends diamonds and passes.",
    icon: "💎",
    sortOrder: 1,
    products: [
      { name: "86 Diamonds", sellPriceEtb: "450" },
      { name: "172 Diamonds", sellPriceEtb: "770" },
      { name: "514 Diamonds", sellPriceEtb: "1630" },
      { name: "1,050 Diamonds", sellPriceEtb: "3250" },
      { name: "2,539 Diamonds", sellPriceEtb: "6950" },
      { name: "3,688 Diamonds", sellPriceEtb: "9550" },
      { name: "5,532 Diamonds", sellPriceEtb: "16000" },
      { name: "12,976 Diamonds", sellPriceEtb: "35500" },
      { name: "18,576 Diamonds", sellPriceEtb: "49000" },
      { name: "Weekly Diamond Pass", sellPriceEtb: "450" },
      { name: "Weekly Diamond Pass 2x", sellPriceEtb: "850" },
      { name: "Weekly Diamond Pass 3x", sellPriceEtb: "1150" },
      { name: "Weekly Diamond Pass 4x", sellPriceEtb: "1650" },
      { name: "Twilight Pass", sellPriceEtb: "1900" },
    ],
  },
  {
    name: "FC Mobile",
    description: "FC Mobile points and Star Pass.",
    icon: "⚽",
    sortOrder: 2,
    products: [
      { name: "80 FC Points (40 + 40)", sellPriceEtb: "250" },
      { name: "200 FC Points (100 + 100)", sellPriceEtb: "360" },
      { name: "1,000 FC Points (500 + 500)", sellPriceEtb: "1800" },
      { name: "2,000 FC Points (1,000 + 1,000)", sellPriceEtb: "2900" },
      { name: "4,000 FC Points (2,000 + 2,000)", sellPriceEtb: "4700" },
      { name: "FC Mobile Star Pass", sellPriceEtb: "2500" },
    ],
  },
  {
    name: "Call of Duty Mobile",
    description: "Call of Duty Mobile CP top-ups.",
    icon: "🔫",
    sortOrder: 3,
    products: [
      { name: "80 CP", sellPriceEtb: "240" },
      { name: "420 CP", sellPriceEtb: "900" },
      { name: "880 CP", sellPriceEtb: "1750" },
      { name: "5,040 CP", sellPriceEtb: "7000" },
      { name: "10,020 CP", sellPriceEtb: "13900" },
    ],
  },
  {
    name: "eFootball",
    description: "eFootball coins and special managers.",
    icon: "⚽",
    sortOrder: 4,
    products: [
      { name: "130 Coins", sellPriceEtb: "350" },
      { name: "300 Coins", sellPriceEtb: "690" },
      { name: "550 Coins", sellPriceEtb: "1090" },
      { name: "750 Coins", sellPriceEtb: "1470" },
      { name: "1,040 Coins", sellPriceEtb: "1870" },
      { name: "2,130 Coins", sellPriceEtb: "3550" },
      { name: "3,250 Coins", sellPriceEtb: "5200" },
      { name: "5,700 Coins", sellPriceEtb: "8150" },
      { name: "12,800 Coins", sellPriceEtb: "0", isActive: false },
      { name: "Mourinho Manager (+150)", sellPriceEtb: "950" },
      { name: "Silverstre Manager (+50)", sellPriceEtb: "299" },
      { name: "Van Nistelrooy Manager (+100)", sellPriceEtb: "600" },
    ],
  },
  {
    name: "TikTok",
    description: "TikTok coins. Account login is required.",
    icon: "🎵",
    sortOrder: 5,
    products: [
      { name: "30 TikTok Coins", sellPriceEtb: "160" },
      { name: "50 TikTok Coins", sellPriceEtb: "190" },
      { name: "60 TikTok Coins", sellPriceEtb: "240" },
      { name: "100 TikTok Coins", sellPriceEtb: "340" },
      { name: "200 TikTok Coins", sellPriceEtb: "560" },
      { name: "300 TikTok Coins", sellPriceEtb: "760" },
      { name: "500 TikTok Coins", sellPriceEtb: "1320" },
      { name: "700 TikTok Coins", sellPriceEtb: "2000" },
      { name: "1,000 TikTok Coins", sellPriceEtb: "2820" },
      { name: "2,000 TikTok Coins", sellPriceEtb: "5100" },
      { name: "3,000 TikTok Coins", sellPriceEtb: "6550" },
    ],
  },
];

async function createManualProduct(data: {
  name: string;
  description?: string;
  icon?: string;
  sortOrder: number;
  isCategory: boolean;
  isActive?: boolean;
  priceEtb?: Prisma.Decimal;
  parentId: string | null;
}) {
  return prisma.manualProduct.create({
    data: {
      name: data.name,
      description: data.description ?? null,
      icon: data.icon ?? null,
      emojiId: null, // filled in later via the admin UI
      imageUrl: null, // filled in later via the admin UI
      sortOrder: data.sortOrder,
      isCategory: data.isCategory,
      isActive: data.isActive ?? true,
      priceEtb: data.priceEtb ?? new Prisma.Decimal(0),
      parentId: data.parentId,
    },
  });
}

async function main() {
  console.log("Clearing existing manual orders (and their payments)...");
  await prisma.manualOrder.deleteMany({});

  console.log("Clearing existing manual products...");
  await prisma.manualProduct.deleteMany({});

  for (const [catIndex, category] of manualCatalog.entries()) {
    const categoryNode = await createManualProduct({
      name: category.name,
      description: category.description,
      icon: category.icon,
      sortOrder: category.sortOrder ?? catIndex + 1,
      isCategory: true,
      parentId: null,
    });

    for (const [prodIndex, product] of category.products.entries()) {
      const basePrice = new Prisma.Decimal(product.sellPriceEtb);
      const finalPrice = basePrice.add(PRICE_MARKUP_ETB);

      await createManualProduct({
        name: product.name,
        icon: category.icon,
        sortOrder: prodIndex + 1,
        isCategory: false,
        isActive: product.isActive ?? true,
        priceEtb: finalPrice,
        parentId: categoryNode.id,
      });
    }
  }

  console.log("Manual catalog seeded.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });