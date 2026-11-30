"use strict";
// import "dotenv/config";
// import prisma from "@/lib/prisma";
// import {
//   getBigCategories,
//   getCategories,
//   getSubCategories,
//   getCategoryRequirements,
// } from "@/lib/shop2topup";
// import { RequirementDataType } from "@/generated/prisma/enums";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
Object.defineProperty(exports, "__esModule", { value: true });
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
require("dotenv/config");
var prisma_1 = require("@/lib/prisma");
var shop2topup_1 = require("@/lib/shop2topup");
var enums_1 = require("@/generated/prisma/enums");
// Seed only Shop2Topup big category 1103, then create a completed test order
// for the existing Telegram user 7158233304 and product 3456 in category 1736.
var BIG_CATEGORY_PROVIDER_ID = 1103;
var CATEGORY_PROVIDER_ID = 1736;
var PRODUCT_PROVIDER_ID = 3456;
var TELEGRAM_ID = "7158233304";
var USD_TO_ETB = 200;
// Stable identifiers make this script safe to run more than once.
var SEEDED_PROVIDER_ORDER_ID = "seed-".concat(TELEGRAM_ID, "-").concat(PRODUCT_PROVIDER_ID);
var SEEDED_RECEIPT_REFERENCE = "SEED-PAYMENT-".concat(TELEGRAM_ID, "-").concat(PRODUCT_PROVIDER_ID);
var SEEDED_ORDER_REFERENCE = "SEED-ORDER-".concat(TELEGRAM_ID, "-").concat(PRODUCT_PROVIDER_ID);
function usdToEtb(usd) {
    return Math.ceil(usd * USD_TO_ETB * 100) / 100;
}
function extractArray(res, key) {
    var obj = res;
    if (!obj)
        return [];
    if (Array.isArray(obj[key]))
        return obj[key];
    if (Array.isArray(obj.data))
        return obj.data;
    var data = obj.data;
    if (data && Array.isArray(data[key]))
        return data[key];
    return [];
}
function mapRequirementDataType(type) {
    switch (type) {
        case "number": return enums_1.RequirementDataType.NUMBER;
        case "single_select": return enums_1.RequirementDataType.SINGLE_SELECT;
        case "multi_select": return enums_1.RequirementDataType.MULTI_SELECT;
        default: return enums_1.RequirementDataType.TEXT;
    }
}
var sleep = function (ms) { return new Promise(function (resolve) { return setTimeout(resolve, ms); }); };
function seedRequirementFields(categoryDbId, providerCategoryId) {
    return __awaiter(this, void 0, void 0, function () {
        var response, requirements, i, field, error_1;
        var _a, _b, _c, _d;
        return __generator(this, function (_e) {
            switch (_e.label) {
                case 0:
                    _e.trys.push([0, 6, , 7]);
                    return [4 /*yield*/, (0, shop2topup_1.getCategoryRequirements)(providerCategoryId)];
                case 1:
                    response = _e.sent();
                    requirements = extractArray(response, "requirements");
                    i = 0;
                    _e.label = 2;
                case 2:
                    if (!(i < requirements.length)) return [3 /*break*/, 5];
                    field = requirements[i];
                    return [4 /*yield*/, prisma_1.default.requirementField.upsert({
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
                                placeholder: (_a = field.placeholder) !== null && _a !== void 0 ? _a : null,
                                selectOptions: (_b = field.select_options) !== null && _b !== void 0 ? _b : undefined,
                                sortOrder: i,
                            },
                            update: {
                                dataType: mapRequirementDataType(field.data_type),
                                placeholder: (_c = field.placeholder) !== null && _c !== void 0 ? _c : null,
                                selectOptions: (_d = field.select_options) !== null && _d !== void 0 ? _d : undefined,
                                sortOrder: i,
                            },
                        })];
                case 3:
                    _e.sent();
                    _e.label = 4;
                case 4:
                    i++;
                    return [3 /*break*/, 2];
                case 5: return [2 /*return*/, requirements.length];
                case 6:
                    error_1 = _e.sent();
                    console.warn("Requirements fetch failed for category ".concat(providerCategoryId, ":"), error_1 instanceof Error ? error_1.message : error_1);
                    return [2 /*return*/, 0];
                case 7: return [2 /*return*/];
            }
        });
    });
}
function seedProducts(categoryDbId, providerCategoryId) {
    return __awaiter(this, void 0, void 0, function () {
        var response, products, count, i, item, providerPriceUsd;
        var _a, _b;
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0: return [4 /*yield*/, (0, shop2topup_1.getSubCategories)(providerCategoryId)];
                case 1:
                    response = _c.sent();
                    products = extractArray(response, "subcategories");
                    count = 0;
                    i = 0;
                    _c.label = 2;
                case 2:
                    if (!(i < products.length)) return [3 /*break*/, 5];
                    item = products[i];
                    providerPriceUsd = Number(item.price);
                    if (!Number.isFinite(providerPriceUsd)) {
                        console.warn("Skipping product ".concat(item.item_id, ": invalid price ").concat(item.price));
                        return [3 /*break*/, 4];
                    }
                    return [4 /*yield*/, prisma_1.default.product.upsert({
                            where: { providerItemId: item.item_id },
                            create: {
                                categoryId: categoryDbId,
                                providerItemId: item.item_id,
                                name: item.name,
                                description: (_a = item.description) !== null && _a !== void 0 ? _a : null,
                                productType: item.product_type === "voucher" ? "VOUCHER" : "TOPUP",
                                providerPriceUsd: providerPriceUsd,
                                priceUpdatedAt: new Date(),
                                sellPriceEtb: usdToEtb(providerPriceUsd),
                                inStock: item.in_stock,
                                sortOrder: i,
                                providerResponse: item,
                                lastSyncedAt: new Date(),
                            },
                            update: {
                                categoryId: categoryDbId,
                                name: item.name,
                                description: (_b = item.description) !== null && _b !== void 0 ? _b : null,
                                productType: item.product_type === "voucher" ? "VOUCHER" : "TOPUP",
                                providerPriceUsd: providerPriceUsd,
                                priceUpdatedAt: new Date(),
                                sellPriceEtb: usdToEtb(providerPriceUsd),
                                inStock: item.in_stock,
                                sortOrder: i,
                                providerResponse: item,
                                lastSyncedAt: new Date(),
                            },
                        })];
                case 3:
                    _c.sent();
                    count++;
                    _c.label = 4;
                case 4:
                    i++;
                    return [3 /*break*/, 2];
                case 5: return [2 /*return*/, count];
            }
        });
    });
}
function seedCategory(bigCategoryDbId, category, sortOrder) {
    return __awaiter(this, void 0, void 0, function () {
        var row, _a, requirementCount, productCount;
        var _b, _c, _d, _e;
        return __generator(this, function (_f) {
            switch (_f.label) {
                case 0: return [4 /*yield*/, prisma_1.default.category.upsert({
                        where: { providerId: category.id },
                        create: {
                            providerId: category.id,
                            bigCategoryId: bigCategoryDbId,
                            name: category.name,
                            description: (_b = category.description) !== null && _b !== void 0 ? _b : null,
                            imageUrl: (_c = category.image_url) !== null && _c !== void 0 ? _c : null,
                            sortOrder: sortOrder,
                            lastSyncedAt: new Date(),
                        },
                        update: {
                            bigCategoryId: bigCategoryDbId,
                            name: category.name,
                            description: (_d = category.description) !== null && _d !== void 0 ? _d : null,
                            imageUrl: (_e = category.image_url) !== null && _e !== void 0 ? _e : null,
                            sortOrder: sortOrder,
                            lastSyncedAt: new Date(),
                        },
                    })];
                case 1:
                    row = _f.sent();
                    return [4 /*yield*/, Promise.all([
                            seedRequirementFields(row.id, category.id),
                            seedProducts(row.id, category.id),
                        ])];
                case 2:
                    _a = _f.sent(), requirementCount = _a[0], productCount = _a[1];
                    console.log("Category ".concat(category.name, " (").concat(category.id, "): ").concat(productCount, " products, ").concat(requirementCount, " requirements"));
                    return [2 /*return*/];
            }
        });
    });
}
function seedCatalog() {
    return __awaiter(this, void 0, void 0, function () {
        var response, bigCategories, target, bigCategoryRow, categoriesResponse, categories, index;
        var _a, _b, _c, _d;
        return __generator(this, function (_e) {
            switch (_e.label) {
                case 0: return [4 /*yield*/, (0, shop2topup_1.getBigCategories)(true)];
                case 1:
                    response = _e.sent();
                    bigCategories = extractArray(response, "big_categories");
                    target = bigCategories.find(function (category) { return Number(category.id) === BIG_CATEGORY_PROVIDER_ID; });
                    if (!target) {
                        throw new Error("Shop2Topup big category ".concat(BIG_CATEGORY_PROVIDER_ID, " was not returned by the API."));
                    }
                    return [4 /*yield*/, prisma_1.default.bigCategory.upsert({
                            where: { providerId: BIG_CATEGORY_PROVIDER_ID },
                            create: {
                                providerId: BIG_CATEGORY_PROVIDER_ID,
                                name: target.name,
                                description: (_a = target.description) !== null && _a !== void 0 ? _a : null,
                                imageUrl: (_b = target.image_url) !== null && _b !== void 0 ? _b : null,
                                sortOrder: 0,
                                lastSyncedAt: new Date(),
                            },
                            update: {
                                name: target.name,
                                description: (_c = target.description) !== null && _c !== void 0 ? _c : null,
                                imageUrl: (_d = target.image_url) !== null && _d !== void 0 ? _d : null,
                                lastSyncedAt: new Date(),
                            },
                        })];
                case 2:
                    bigCategoryRow = _e.sent();
                    console.log("Seeding big category ".concat(target.name, " (").concat(BIG_CATEGORY_PROVIDER_ID, ")"));
                    return [4 /*yield*/, (0, shop2topup_1.getCategories)({
                            bigCategoryId: BIG_CATEGORY_PROVIDER_ID,
                            forUI: true,
                        })];
                case 3:
                    categoriesResponse = _e.sent();
                    categories = extractArray(categoriesResponse, "categories");
                    console.log("Found ".concat(categories.length, " categories."));
                    index = 0;
                    _e.label = 4;
                case 4:
                    if (!(index < categories.length)) return [3 /*break*/, 8];
                    return [4 /*yield*/, seedCategory(bigCategoryRow.id, categories[index], index)];
                case 5:
                    _e.sent();
                    return [4 /*yield*/, sleep(150)];
                case 6:
                    _e.sent();
                    _e.label = 7;
                case 7:
                    index++;
                    return [3 /*break*/, 4];
                case 8: return [2 /*return*/];
            }
        });
    });
}
function seedCompletedOrder() {
    return __awaiter(this, void 0, void 0, function () {
        var user, category, product, quantity, totalEtb, providerUnitUsd;
        var _this = this;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0: return [4 /*yield*/, prisma_1.default.user.findUnique({
                        where: { telegramId: TELEGRAM_ID },
                    })];
                case 1:
                    user = _b.sent();
                    if (!user) {
                        throw new Error("No user found with Telegram ID ".concat(TELEGRAM_ID, ". Catalog was seeded, but no order was created."));
                    }
                    return [4 /*yield*/, prisma_1.default.category.findUnique({
                            where: { providerId: CATEGORY_PROVIDER_ID },
                            include: { bigCategory: true },
                        })];
                case 2:
                    category = _b.sent();
                    if (!category || category.bigCategory.providerId !== BIG_CATEGORY_PROVIDER_ID) {
                        throw new Error("Category ".concat(CATEGORY_PROVIDER_ID, " was not found under big category ").concat(BIG_CATEGORY_PROVIDER_ID, "."));
                    }
                    return [4 /*yield*/, prisma_1.default.product.findUnique({
                            where: { providerItemId: PRODUCT_PROVIDER_ID },
                        })];
                case 3:
                    product = _b.sent();
                    if (!product || product.categoryId !== category.id) {
                        throw new Error("Product ".concat(PRODUCT_PROVIDER_ID, " was not found in category ").concat(CATEGORY_PROVIDER_ID, "."));
                    }
                    quantity = 1;
                    totalEtb = Number(product.sellPriceEtb) * quantity;
                    providerUnitUsd = Number((_a = product.providerPriceUsd) !== null && _a !== void 0 ? _a : 0);
                    return [4 /*yield*/, prisma_1.default.$transaction(function (tx) { return __awaiter(_this, void 0, void 0, function () {
                            var existingItem, orderId, order;
                            return __generator(this, function (_a) {
                                switch (_a.label) {
                                    case 0: return [4 /*yield*/, tx.orderItem.findUnique({
                                            where: { providerOrderId: SEEDED_PROVIDER_ORDER_ID },
                                            include: { order: true },
                                        })];
                                    case 1:
                                        existingItem = _a.sent();
                                        if (!existingItem) return [3 /*break*/, 5];
                                        orderId = existingItem.orderId;
                                        return [4 /*yield*/, tx.order.update({
                                                where: { id: orderId },
                                                data: {
                                                    status: "COMPLETED",
                                                    totalAmountEtb: totalEtb,
                                                },
                                            })];
                                    case 2:
                                        _a.sent();
                                        return [4 /*yield*/, tx.orderItem.update({
                                                where: { id: existingItem.id },
                                                data: {
                                                    productId: product.id,
                                                    productName: product.name,
                                                    categoryName: category.name,
                                                    bigCategoryName: category.bigCategory.name,
                                                    quantity: quantity,
                                                    unitPriceEtb: product.sellPriceEtb,
                                                    providerStatus: "COMPLETED",
                                                    expectedUnitPriceUsd: providerUnitUsd,
                                                    providerUnitPriceUsd: providerUnitUsd,
                                                    providerChargedUsd: providerUnitUsd * quantity,
                                                    lastPolledAt: new Date(),
                                                    providerResponse: { seed: true, note: "Locally seeded completed test order; no provider fulfillment was submitted." },
                                                },
                                            })];
                                    case 3:
                                        _a.sent();
                                        return [4 /*yield*/, tx.providerSubTransaction.upsert({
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
                                            })];
                                    case 4:
                                        _a.sent();
                                        return [3 /*break*/, 7];
                                    case 5: return [4 /*yield*/, tx.order.create({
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
                                                        quantity: quantity,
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
                                        })];
                                    case 6:
                                        order = _a.sent();
                                        orderId = order.id;
                                        _a.label = 7;
                                    case 7: return [4 /*yield*/, tx.payment.upsert({
                                            where: { orderId: orderId },
                                            create: {
                                                orderId: orderId,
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
                                        })];
                                    case 8:
                                        _a.sent();
                                        return [2 /*return*/];
                                }
                            });
                        }); })];
                case 4:
                    _b.sent();
                    console.log("Created/updated completed test order for Telegram user ".concat(TELEGRAM_ID, ": ") +
                        "".concat(product.name, " (").concat(PRODUCT_PROVIDER_ID, "), ETB ").concat(totalEtb.toFixed(2), ". ") +
                        "Payment is marked VERIFIED (synthetic seed data).");
                    return [2 /*return*/];
            }
        });
    });
}
function main() {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, seedCatalog()];
                case 1:
                    _a.sent();
                    return [4 /*yield*/, seedCompletedOrder()];
                case 2:
                    _a.sent();
                    console.log("Seed finished.");
                    return [2 /*return*/];
            }
        });
    });
}
main()
    .catch(function (error) {
    console.error("Seed failed:", error);
    process.exitCode = 1;
})
    .finally(function () { return __awaiter(void 0, void 0, void 0, function () {
    return __generator(this, function (_a) {
        switch (_a.label) {
            case 0: return [4 /*yield*/, prisma_1.default.$disconnect()];
            case 1:
                _a.sent();
                return [2 /*return*/];
        }
    });
}); });
