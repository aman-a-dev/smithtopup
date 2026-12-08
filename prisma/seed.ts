// import "dotenv/config";
// import prisma from "@/lib/prisma";
// import {
//   getBigCategories,
//   getCategories,
//   getSubCategories,
//   getCategoryRequirements,
// } from "@/lib/shop2topup";
// import { RequirementDataType } from "@/generated/prisma/enums";

// // ── FX rate ──────────────────────────────────────────────
// // 1 USD = 200 ETB (hardcoded per request — swap for a live rate source later)
// const USD_TO_ETB = 200;

// function usdToEtb(usd: number): number {
//   return Math.round(usd * USD_TO_ETB * 100) / 100;
// }

// // ── Raw API shapes ───────────────────────────────────────
// // The shop2topup.ts client's typed interfaces (big_categories / categories /
// // subcategories / requirements keys) don't match what the API actually
// // returns — the real envelope is `{ success: true, data: [...] }` with
// // snake_case fields like `image_url`. We parse the raw JSON ourselves
// // instead of trusting those types, and tolerate either shape in case some
// // endpoints differ from others.
// interface RawBigCategory {
//   id: number;
//   name: string;
//   description?: string | null;
//   image_url?: string | null;
// }

// interface RawCategory {
//   id: number;
//   name: string;
//   description?: string | null;
//   image_url?: string | null;
// }

// interface RawSubCategory {
//   item_id: number;
//   name: string;
//   description?: string | null;
//   price: string;
//   in_stock: boolean;
//   product_type: "topup" | "voucher";
// }

// interface RawRequirementField {
//   field_name: string;
//   data_type: "text" | "number" | "single_select" | "multi_select";
//   placeholder?: string | null;
//   select_options?: string[] | null;
// }

// // Pulls an array out of a response, trying (in order): the given key at the
// // top level, the whole `data` field (if it's already an array), and the
// // given key nested inside `data`.
// function extractArray<T>(res: unknown, key: string): T[] {
//   const obj = res as Record<string, unknown> | null | undefined;
//   if (!obj) return [];

//   if (Array.isArray(obj[key])) return obj[key] as T[];
//   if (Array.isArray(obj.data)) return obj.data as T[];

//   const data = obj.data as Record<string, unknown> | undefined;
//   if (data && Array.isArray(data[key])) return data[key] as T[];

//   return [];
// }

// function mapRequirementDataType(
//   dataType: RawRequirementField["data_type"],
// ): RequirementDataType {
//   switch (dataType) {
//     case "text":
//       return RequirementDataType.TEXT;
//     case "number":
//       return RequirementDataType.NUMBER;
//     case "single_select":
//       return RequirementDataType.SINGLE_SELECT;
//     case "multi_select":
//       return RequirementDataType.MULTI_SELECT;
//     default:
//       return RequirementDataType.TEXT;
//   }
// }

// // Small delay helper so we don't hammer the provider API across many categories
// const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// async function seedRequirementFields(categoryDbId: string, providerCategoryId: number) {
//   try {
//     const res = await getCategoryRequirements(providerCategoryId);
//     const requirements = extractArray<RawRequirementField>(res, "requirements");

//     for (let i = 0; i < requirements.length; i++) {
//       const field = requirements[i];
//       await prisma.requirementField.upsert({
//         where: {
//           categoryId_fieldName: {
//             categoryId: categoryDbId,
//             fieldName: field.field_name,
//           },
//         },
//         create: {
//           categoryId: categoryDbId,
//           fieldName: field.field_name,
//           dataType: mapRequirementDataType(field.data_type),
//           placeholder: field.placeholder ?? null,
//           selectOptions: field.select_options ?? undefined,
//           sortOrder: i,
//         },
//         update: {
//           dataType: mapRequirementDataType(field.data_type),
//           placeholder: field.placeholder ?? null,
//           selectOptions: field.select_options ?? undefined,
//           sortOrder: i,
//         },
//       });
//     }

//     return requirements.length;
//   } catch (err) {
//     console.warn(
//       `    ! requirements fetch failed for category ${providerCategoryId}: ${
//         err instanceof Error ? err.message : String(err)
//       }`,
//     );
//     return 0;
//   }
// }

// async function seedProducts(categoryDbId: string, providerCategoryId: number) {
//   const res = await getSubCategories(providerCategoryId);
//   const subcategories = extractArray<RawSubCategory>(res, "subcategories");

//   let count = 0;
//   for (let i = 0; i < subcategories.length; i++) {
//     const sub = subcategories[i];
//     const providerPriceUsd = Number(sub.price);
//     const sellPriceEtb = usdToEtb(providerPriceUsd);

//     await prisma.product.upsert({
//       where: { providerItemId: sub.item_id },
//       create: {
//         categoryId: categoryDbId,
//         providerItemId: sub.item_id,
//         name: sub.name,
//         description: sub.description ?? null,
//         productType: sub.product_type === "voucher" ? "VOUCHER" : "TOPUP",
//         providerPriceUsd,
//         priceUpdatedAt: new Date(),
//         sellPriceEtb,
//         inStock: sub.in_stock,
//         sortOrder: i,
//         providerResponse: sub as unknown as object,
//         lastSyncedAt: new Date(),
//       },
//       update: {
//         name: sub.name,
//         description: sub.description ?? null,
//         productType: sub.product_type === "voucher" ? "VOUCHER" : "TOPUP",
//         providerPriceUsd,
//         priceUpdatedAt: new Date(),
//         sellPriceEtb,
//         inStock: sub.in_stock,
//         sortOrder: i,
//         providerResponse: sub as unknown as object,
//         lastSyncedAt: new Date(),
//       },
//     });
//     count++;
//   }

//   return count;
// }

// async function seedCategory(bigCategoryDbId: string, category: RawCategory, sortOrder: number) {
//   const categoryRow = await prisma.category.upsert({
//     where: { providerId: category.id },
//     create: {
//       providerId: category.id,
//       bigCategoryId: bigCategoryDbId,
//       name: category.name,
//       description: category.description ?? null,
//       imageUrl: category.image_url ?? null,
//       sortOrder,
//       lastSyncedAt: new Date(),
//     },
//     update: {
//       name: category.name,
//       description: category.description ?? null,
//       imageUrl: category.image_url ?? null,
//       bigCategoryId: bigCategoryDbId,
//       sortOrder,
//       lastSyncedAt: new Date(),
//     },
//   });

//   const [reqCount, productCount] = await Promise.all([
//     seedRequirementFields(categoryRow.id, category.id),
//     seedProducts(categoryRow.id, category.id),
//   ]);

//   console.log(
//     `  - Category "${category.name}" (id ${category.id}): ${productCount} products, ${reqCount} requirement fields`,
//   );
// }

// async function seedBigCategory(bigCategory: RawBigCategory, sortOrder: number) {
//   const bigCategoryRow = await prisma.bigCategory.upsert({
//     where: { providerId: bigCategory.id },
//     create: {
//       providerId: bigCategory.id,
//       name: bigCategory.name,
//       description: bigCategory.description ?? null,
//       imageUrl: bigCategory.image_url ?? null,
//       sortOrder,
//       lastSyncedAt: new Date(),
//     },
//     update: {
//       name: bigCategory.name,
//       description: bigCategory.description ?? null,
//       imageUrl: bigCategory.image_url ?? null,
//       sortOrder,
//       lastSyncedAt: new Date(),
//     },
//   });

//   console.log(`BigCategory "${bigCategory.name}" (id ${bigCategory.id})`);

//   const categoriesRes = await getCategories({ bigCategoryId: bigCategory.id, forUI: true });
//   const categories = extractArray<RawCategory>(categoriesRes, "categories");

//   console.log(`  fetched ${categories.length} categories`);

//   for (let i = 0; i < categories.length; i++) {
//     await seedCategory(bigCategoryRow.id, categories[i], i);
//     await sleep(150); // be polite to the provider API
//   }
// }

// async function main() {
//   console.log("Fetching big categories from shop2topup (filtered to id 1 and 2)...");

//   const rawRes = await getBigCategories(true);
//   const allBigCategories = extractArray<RawBigCategory>(rawRes, "big_categories");

//   const bigCategories = allBigCategories.filter(
//     (bc) => Number(bc.id) === 1 || Number(bc.id) === 2,
//   );

//   console.log(
//     `Found ${bigCategories.length} matching big categories: ${
//       bigCategories.map((bc) => `${bc.name} (${bc.id})`).join(", ") || "(none)"
//     }`,
//   );

//   if (bigCategories.length === 0) {
//     console.warn("No big categories with id 1 or 2 found. Nothing to seed.");
//     return;
//   }

//   for (let i = 0; i < bigCategories.length; i++) {
//     await seedBigCategory(bigCategories[i], i);
//   }

//   console.log("Seed complete.");
// }

// main()
//   .catch((err) => {
//     console.error("Seed failed:", err);
//     process.exitCode = 1;
//   })
//   .finally(async () => {
//     await prisma.$disconnect();
//   });

/*
import "dotenv/config";
import prisma from "@/lib/prisma";
import {
  getBigCategories,
  getCategories,
  getSubCategories,
  getCategoryRequirements,
} from "@/lib/shop2topup";
import { RequirementDataType } from "@/generated/prisma/enums";

// Seed only Shop2Topup big category 1103, then create a completed test order
// for the existing Telegram user 7158233304 and product 3456 in category 1736.

const BIG_CATEGORY_PROVIDER_ID = 1103;
const CATEGORY_PROVIDER_ID = 1736;
const PRODUCT_PROVIDER_ID = 3456;
const TELEGRAM_ID = "7158233304";
const USD_TO_ETB = 200;

// Stable identifiers make this script safe to run more than once.
const SEEDED_PROVIDER_ORDER_ID = `seed-${TELEGRAM_ID}-${PRODUCT_PROVIDER_ID}`;
const SEEDED_RECEIPT_REFERENCE = `SEED-PAYMENT-${TELEGRAM_ID}-${PRODUCT_PROVIDER_ID}`;
const SEEDED_ORDER_REFERENCE = `SEED-ORDER-${TELEGRAM_ID}-${PRODUCT_PROVIDER_ID}`;

function usdToEtb(usd: number): number {
  return Math.ceil(usd * USD_TO_ETB * 100) / 100;
}

interface RawBigCategory {
  id: number;
  name: string;
  description?: string | null;
  image_url?: string | null;
}
interface RawCategory {
  id: number;
  name: string;
  description?: string | null;
  image_url?: string | null;
}
interface RawSubCategory {
  item_id: number;
  name: string;
  description?: string | null;
  price: string | number;
  in_stock: boolean;
  product_type: "topup" | "voucher";
}
interface RawRequirementField {
  field_name: string;
  data_type: "text" | "number" | "single_select" | "multi_select";
  placeholder?: string | null;
  select_options?: string[] | null;
}

function extractArray<T>(res: unknown, key: string): T[] {
  const obj = res as Record<string, unknown> | null | undefined;
  if (!obj) return [];
  if (Array.isArray(obj[key])) return obj[key] as T[];
  if (Array.isArray(obj.data)) return obj.data as T[];
  const data = obj.data as Record<string, unknown> | undefined;
  if (data && Array.isArray(data[key])) return data[key] as T[];
  return [];
}

function mapRequirementDataType(type: RawRequirementField["data_type"]) {
  switch (type) {
    case "number": return RequirementDataType.NUMBER;
    case "single_select": return RequirementDataType.SINGLE_SELECT;
    case "multi_select": return RequirementDataType.MULTI_SELECT;
    default: return RequirementDataType.TEXT;
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function seedRequirementFields(categoryDbId: string, providerCategoryId: number) {
  try {
    const response = await getCategoryRequirements(providerCategoryId);
    const requirements = extractArray<RawRequirementField>(response, "requirements");

    for (let i = 0; i < requirements.length; i++) {
      const field = requirements[i];
      await prisma.requirementField.upsert({
        where: {
          categoryId_fieldName: {
            categoryId: categoryDbId,
            fieldName: field.field_name,
          },
        },
        create: {
          categoryId: categoryDbId,
          fieldName: field.field_name,
          dataType: mapRequirementDataType(field.data_type),
          placeholder: field.placeholder ?? null,
          selectOptions: field.select_options ?? undefined,
          sortOrder: i,
        },
        update: {
          dataType: mapRequirementDataType(field.data_type),
          placeholder: field.placeholder ?? null,
          selectOptions: field.select_options ?? undefined,
          sortOrder: i,
        },
      });
    }
    return requirements.length;
  } catch (error) {
    console.warn(
      `Requirements fetch failed for category ${providerCategoryId}:`,
      error instanceof Error ? error.message : error,
    );
    return 0;
  }
}

async function seedProducts(categoryDbId: string, providerCategoryId: number) {
  const response = await getSubCategories(providerCategoryId);
  const products = extractArray<RawSubCategory>(response, "subcategories");
  let count = 0;

  for (let i = 0; i < products.length; i++) {
    const item = products[i];
    const providerPriceUsd = Number(item.price);
    if (!Number.isFinite(providerPriceUsd)) {
      console.warn(`Skipping product ${item.item_id}: invalid price ${item.price}`);
      continue;
    }

    await prisma.product.upsert({
      where: { providerItemId: item.item_id },
      create: {
        categoryId: categoryDbId,
        providerItemId: item.item_id,
        name: item.name,
        description: item.description ?? null,
        productType: item.product_type === "voucher" ? "VOUCHER" : "TOPUP",
        providerPriceUsd,
        priceUpdatedAt: new Date(),
        sellPriceEtb: usdToEtb(providerPriceUsd),
        inStock: item.in_stock,
        sortOrder: i,
        providerResponse: item as unknown as object,
        lastSyncedAt: new Date(),
      },
      update: {
        categoryId: categoryDbId,
        name: item.name,
        description: item.description ?? null,
        productType: item.product_type === "voucher" ? "VOUCHER" : "TOPUP",
        providerPriceUsd,
        priceUpdatedAt: new Date(),
        sellPriceEtb: usdToEtb(providerPriceUsd),
        inStock: item.in_stock,
        sortOrder: i,
        providerResponse: item as unknown as object,
        lastSyncedAt: new Date(),
      },
    });
    count++;
  }
  return count;
}

async function seedCategory(bigCategoryDbId: string, category: RawCategory, sortOrder: number) {
  const row = await prisma.category.upsert({
    where: { providerId: category.id },
    create: {
      providerId: category.id,
      bigCategoryId: bigCategoryDbId,
      name: category.name,
      description: category.description ?? null,
      imageUrl: category.image_url ?? null,
      sortOrder,
      lastSyncedAt: new Date(),
    },
    update: {
      bigCategoryId: bigCategoryDbId,
      name: category.name,
      description: category.description ?? null,
      imageUrl: category.image_url ?? null,
      sortOrder,
      lastSyncedAt: new Date(),
    },
  });

  const [requirementCount, productCount] = await Promise.all([
    seedRequirementFields(row.id, category.id),
    seedProducts(row.id, category.id),
  ]);
  console.log(
    `Category ${category.name} (${category.id}): ${productCount} products, ${requirementCount} requirements`,
  );
}

async function seedCatalog() {
  const response = await getBigCategories(true);
  const bigCategories = extractArray<RawBigCategory>(response, "big_categories");
  const target = bigCategories.find((category) => Number(category.id) === BIG_CATEGORY_PROVIDER_ID);

  if (!target) {
    throw new Error(`Shop2Topup big category ${BIG_CATEGORY_PROVIDER_ID} was not returned by the API.`);
  }

  const bigCategoryRow = await prisma.bigCategory.upsert({
    where: { providerId: BIG_CATEGORY_PROVIDER_ID },
    create: {
      providerId: BIG_CATEGORY_PROVIDER_ID,
      name: target.name,
      description: target.description ?? null,
      imageUrl: target.image_url ?? null,
      sortOrder: 0,
      lastSyncedAt: new Date(),
    },
    update: {
      name: target.name,
      description: target.description ?? null,
      imageUrl: target.image_url ?? null,
      lastSyncedAt: new Date(),
    },
  });

  console.log(`Seeding big category ${target.name} (${BIG_CATEGORY_PROVIDER_ID})`);

  const categoriesResponse = await getCategories({
    bigCategoryId: BIG_CATEGORY_PROVIDER_ID,
    forUI: true,
  });
  const categories = extractArray<RawCategory>(categoriesResponse, "categories");
  console.log(`Found ${categories.length} categories.`);

  for (let index = 0; index < categories.length; index++) {
    await seedCategory(bigCategoryRow.id, categories[index], index);
    await sleep(150);
  }
}

async function seedCompletedOrder() {
  const user = await prisma.user.findUnique({
    where: { telegramId: TELEGRAM_ID },
  });
  if (!user) {
    throw new Error(`No user found with Telegram ID ${TELEGRAM_ID}. Catalog was seeded, but no order was created.`);
  }

  const category = await prisma.category.findUnique({
    where: { providerId: CATEGORY_PROVIDER_ID },
    include: { bigCategory: true },
  });
  if (!category || category.bigCategory.providerId !== BIG_CATEGORY_PROVIDER_ID) {
    throw new Error(
      `Category ${CATEGORY_PROVIDER_ID} was not found under big category ${BIG_CATEGORY_PROVIDER_ID}.`,
    );
  }

  const product = await prisma.product.findUnique({
    where: { providerItemId: PRODUCT_PROVIDER_ID },
  });
  if (!product || product.categoryId !== category.id) {
    throw new Error(
      `Product ${PRODUCT_PROVIDER_ID} was not found in category ${CATEGORY_PROVIDER_ID}.`,
    );
  }

  const quantity = 1;
  const totalEtb = Number(product.sellPriceEtb) * quantity;
  const providerUnitUsd = Number(product.providerPriceUsd ?? 0);

  await prisma.$transaction(async (tx) => {
    // Reuse an existing seeded order item if this script has already run.
    const existingItem = await tx.orderItem.findUnique({
      where: { providerOrderId: SEEDED_PROVIDER_ORDER_ID },
      include: { order: true },
    });

    let orderId: string;

    if (existingItem) {
      orderId = existingItem.orderId;
      await tx.order.update({
        where: { id: orderId },
        data: {
          status: "COMPLETED",
          totalAmountEtb: totalEtb,
        },
      });
      await tx.orderItem.update({
        where: { id: existingItem.id },
        data: {
          productId: product.id,
          productName: product.name,
          categoryName: category.name,
          bigCategoryName: category.bigCategory.name,
          quantity,
          unitPriceEtb: product.sellPriceEtb,
          providerStatus: "COMPLETED",
          expectedUnitPriceUsd: providerUnitUsd,
          providerUnitPriceUsd: providerUnitUsd,
          providerChargedUsd: providerUnitUsd * quantity,
          lastPolledAt: new Date(),
          providerResponse: { seed: true, note: "Locally seeded completed test order; no provider fulfillment was submitted." },
        },
      });
      await tx.providerSubTransaction.upsert({
        where: {
          orderItemId_unitIndex: {
            orderItemId: existingItem.id,
            unitIndex: 1,
          },
        },
        create: {
          orderItemId: existingItem.id,
          unitIndex: 1,
          status: "COMPLETED",
          amountUsd: providerUnitUsd,
          completedAt: new Date(),
          providerRaw: { seed: true },
        },
        update: {
          status: "COMPLETED",
          amountUsd: providerUnitUsd,
          completedAt: new Date(),
          providerRaw: { seed: true },
        },
      });
    } else {
      const order = await tx.order.create({
        data: {
          reference: SEEDED_ORDER_REFERENCE,
          userId: user.id,
          status: "COMPLETED",
          totalAmountEtb: totalEtb,
          items: {
            create: {
              productId: product.id,
              productName: product.name,
              categoryName: category.name,
              bigCategoryName: category.bigCategory.name,
              quantity,
              unitPriceEtb: product.sellPriceEtb,
              providerOrderId: SEEDED_PROVIDER_ORDER_ID,
              providerStatus: "COMPLETED",
              expectedUnitPriceUsd: providerUnitUsd,
              providerUnitPriceUsd: providerUnitUsd,
              providerChargedUsd: providerUnitUsd * quantity,
              lastPolledAt: new Date(),
              providerResponse: { seed: true, note: "Locally seeded completed test order; no provider fulfillment was submitted." },
              subTransactions: {
                create: {
                  unitIndex: 1,
                  status: "COMPLETED",
                  amountUsd: providerUnitUsd,
                  completedAt: new Date(),
                  providerRaw: { seed: true },
                },
              },
            },
          },
        },
      });
      orderId = order.id;
    }

    await tx.payment.upsert({
      where: { orderId },
      create: {
        orderId,
        amountEtb: totalEtb,
        receiptReference: SEEDED_RECEIPT_REFERENCE,
        status: "VERIFIED",
        verifiedAt: new Date(),
        providerRaw: {
          seed: true,
          method: "TEST_SEED",
          note: "Synthetic verified payment record for local testing; no real payment was processed.",
        },
      },
      update: {
        amountEtb: totalEtb,
        receiptReference: SEEDED_RECEIPT_REFERENCE,
        status: "VERIFIED",
        verifiedAt: new Date(),
        failureReason: null,
        providerRaw: {
          seed: true,
          method: "TEST_SEED",
          note: "Synthetic verified payment record for local testing; no real payment was processed.",
        },
      },
    });
  });

  console.log(
    `Created/updated completed test order for Telegram user ${TELEGRAM_ID}: ` +
    `${product.name} (${PRODUCT_PROVIDER_ID}), ETB ${totalEtb.toFixed(2)}. ` +
    `Payment is marked VERIFIED (synthetic seed data).`,
  );
}

async function main() {
  await seedCatalog();
  await seedCompletedOrder();
  console.log("Seed finished.");
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

*/