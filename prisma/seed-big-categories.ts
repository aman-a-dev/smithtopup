import "dotenv/config";
import prisma from "@/lib/prisma";
import {
  getBigCategories,
  getCategories,
  getSubCategories,
  getCategoryRequirements,
} from "@/lib/shop2topup";
import { RequirementDataType } from "@/generated/prisma/enums";

// ── Configuration ────────────────────────────────────────
// Only these shop2topup big categories will be seeded.
// Provider IDs taken from the shop2topup catalog:
//   eFootball Coin / eFootball                  → 2041
//   Blood Strike                                → 241
//   Call of Duty                                → 2060
//   Call of Duty Mobile                         → 260
//   Roblox Robux                                → 1042
//   FC Mobile Points / EA FC Mobile             → 266
//   FC Mobile Points (alt listing) / EA FC      → 1043
//   Mobile Legends: Bang Bang                   → 264
const TARGET_BIG_CATEGORY_IDS = [2041, 241, 2060, 260, 1042, 266, 1043, 264];

// 1 USD = 200 ETB (hardcoded per project policy — swap for a live rate source later)
const USD_TO_ETB = 200;

function usdToEtb(usd: number): number {
  return Math.round(usd * USD_TO_ETB * 100) / 100;
}

// ── Raw API shapes ───────────────────────────────────────
// The shop2topup client’s typed interfaces are not always
// aligned with the live API envelope. We parse raw JSON
// ourselves and tolerate multiple shapes.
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
  price: string;
  in_stock: boolean;
  product_type: "topup" | "voucher";
}

interface RawRequirementField {
  field_name: string;
  data_type: "text" | "number" | "single_select" | "multi_select";
  placeholder?: string | null;
  select_options?: string[] | null;
}

// Pulls an array out of a response, trying (in order):
// the given key at top level, the whole `data` field (if array),
// and the given key nested inside `data`.
function extractArray<T>(res: unknown, key: string): T[] {
  const obj = res as Record<string, unknown> | null | undefined;
  if (!obj) return [];

  if (Array.isArray(obj[key])) return obj[key] as T[];
  if (Array.isArray(obj.data)) return obj.data as T[];

  const data = obj.data as Record<string, unknown> | undefined;
  if (data && Array.isArray(data[key])) return data[key] as T[];

  return [];
}

function mapRequirementDataType(
  dataType: RawRequirementField["data_type"],
): RequirementDataType {
  switch (dataType) {
    case "text":
      return RequirementDataType.TEXT;
    case "number":
      return RequirementDataType.NUMBER;
    case "single_select":
      return RequirementDataType.SINGLE_SELECT;
    case "multi_select":
      return RequirementDataType.MULTI_SELECT;
    default:
      return RequirementDataType.TEXT;
  }
}

// Small delay helper so we don’t hammer the provider API across many categories
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function seedRequirementFields(
  categoryDbId: string,
  providerCategoryId: number,
) {
  try {
    const res = await getCategoryRequirements(providerCategoryId);
    const requirements = extractArray<RawRequirementField>(res, "requirements");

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
  } catch (err) {
    console.warn(
      `    ! requirements fetch failed for category ${providerCategoryId}: ${err instanceof Error ? err.message : String(err)
      }`,
    );
    return 0;
  }
}

async function seedProducts(
  categoryDbId: string,
  providerCategoryId: number,
) {
  const res = await getSubCategories(providerCategoryId);
  const subcategories = extractArray<RawSubCategory>(res, "subcategories");

  let count = 0;
  for (let i = 0; i < subcategories.length; i++) {
    const sub = subcategories[i];
    const providerPriceUsd = Number(sub.price);

    if (!Number.isFinite(providerPriceUsd)) {
      console.warn(
        `    ! Skipping product ${sub.item_id}: invalid price "${sub.price}"`,
      );
      continue;
    }

    await prisma.product.upsert({
      where: { providerItemId: sub.item_id },
      create: {
        categoryId: categoryDbId,
        providerItemId: sub.item_id,
        name: sub.name,
        description: sub.description ?? null,
        productType: sub.product_type === "voucher" ? "VOUCHER" : "TOPUP",
        providerPriceUsd,
        priceUpdatedAt: new Date(),
        sellPriceEtb: usdToEtb(providerPriceUsd),
        inStock: sub.in_stock,
        sortOrder: i,
        providerResponse: sub as unknown as object,
        lastSyncedAt: new Date(),
      },
      update: {
        categoryId: categoryDbId,
        name: sub.name,
        description: sub.description ?? null,
        productType: sub.product_type === "voucher" ? "VOUCHER" : "TOPUP",
        providerPriceUsd,
        priceUpdatedAt: new Date(),
        sellPriceEtb: usdToEtb(providerPriceUsd),
        inStock: sub.in_stock,
        sortOrder: i,
        providerResponse: sub as unknown as object,
        lastSyncedAt: new Date(),
      },
    });
    count++;
  }

  return count;
}

async function seedCategory(
  bigCategoryDbId: string,
  category: RawCategory,
  sortOrder: number,
) {
  const categoryRow = await prisma.category.upsert({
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
      name: category.name,
      description: category.description ?? null,
      imageUrl: category.image_url ?? null,
      bigCategoryId: bigCategoryDbId,
      sortOrder,
      lastSyncedAt: new Date(),
    },
  });

  const [reqCount, productCount] = await Promise.all([
    seedRequirementFields(categoryRow.id, category.id),
    seedProducts(categoryRow.id, category.id),
  ]);

  console.log(
    `  - Category "${category.name}" (id ${category.id}): ${productCount} products, ${reqCount} requirement fields`,
  );
}

async function seedBigCategory(
  bigCategory: RawBigCategory,
  sortOrder: number,
) {
  const bigCategoryRow = await prisma.bigCategory.upsert({
    where: { providerId: bigCategory.id },
    create: {
      providerId: bigCategory.id,
      name: bigCategory.name,
      description: bigCategory.description ?? null,
      imageUrl: bigCategory.image_url ?? null,
      sortOrder,
      lastSyncedAt: new Date(),
    },
    update: {
      name: bigCategory.name,
      description: bigCategory.description ?? null,
      imageUrl: bigCategory.image_url ?? null,
      sortOrder,
      lastSyncedAt: new Date(),
    },
  });

  console.log(`BigCategory "${bigCategory.name}" (id ${bigCategory.id})`);

  const categoriesRes = await getCategories({
    bigCategoryId: bigCategory.id,
    forUI: true,
  });
  const categories = extractArray<RawCategory>(categoriesRes, "categories");

  console.log(`  fetched ${categories.length} categories`);

  for (let i = 0; i < categories.length; i++) {
    await seedCategory(bigCategoryRow.id, categories[i], i);
    await sleep(150); // be polite to the provider API
  }
}

async function main() {
  console.log(
    "Fetching big categories from shop2topup (filtered to target provider IDs)...",
  );

  const rawRes = await getBigCategories(true);
  const allBigCategories = extractArray<RawBigCategory>(
    rawRes,
    "big_categories",
  );

  const bigCategories = allBigCategories.filter((bc) =>
    TARGET_BIG_CATEGORY_IDS.includes(Number(bc.id)),
  );

  const foundIds = new Set(bigCategories.map((bc) => Number(bc.id)));
  for (const id of TARGET_BIG_CATEGORY_IDS) {
    if (!foundIds.has(id)) {
      console.warn(`  ! Big category ${id} was not returned by the API.`);
    }
  }

  console.log(
    `Found ${bigCategories.length} of ${TARGET_BIG_CATEGORY_IDS.length} target big categories: ${bigCategories.map((bc) => `${bc.name} (${bc.id})`).join(", ") ||
    "(none)"
    }`,
  );

  if (bigCategories.length === 0) {
    console.warn("No matching big categories found. Nothing to seed.");
    return;
  }

  for (let i = 0; i < bigCategories.length; i++) {
    await seedBigCategory(bigCategories[i], i);
    await sleep(150);
  }

  console.log("Seed complete.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });