"use server";

import prisma from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/get-user";
import { serializeDecimals } from "@/lib/utils";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAccount, type AccountInfo } from "@/lib/shop2topup";
import { getStatus as getLinksEtStatus } from "@/lib/payment";
import type { OrderStatus, PaymentStatus, UserRole } from "@/generated/prisma/enums";

// ─────────────────────────────────────────────
// Shared helpers
// ─────────────────────────────────────────────

/** Throws if the current session is not an ADMIN role. */
async function requireAdminSession() {
  await requireAdmin();
}

function errorMessage(err: unknown, fallback: string): string {
  const code = (err as { code?: string })?.code;
  if (code) return `${fallback} (${code})`;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

// ─────────────────────────────────────────────
// Dashboard — the /admin overview page
// ─────────────────────────────────────────────

export interface DashboardCounts {
  totalUsers: number;
  totalOrders: number;
  totalProducts: number;
  activeProducts: number;
  reviewPayments: number;
}

export interface DashboardOrderStatusBreakdown {
  status: OrderStatus;
  count: number;
}

export interface DashboardRecentOrder {
  id: string;
  reference: string;
  status: OrderStatus;
  totalAmountEtb: string;
  createdAt: string;
  user: { name: string | null; username: string | null; telegramId: string };
  payment: { status: PaymentStatus } | null;
}

export interface DashboardRecentPayment {
  id: string;
  amountEtb: string;
  status: PaymentStatus;
  receiptReference: string;
  createdAt: string;
  order: {
    reference: string;
    user: { name: string | null; username: string | null };
  };
}

export type ProviderResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export interface DashboardStats {
  counts: DashboardCounts;
  revenueEtb: number;
  ordersByStatus: DashboardOrderStatusBreakdown[];
  recentOrders: DashboardRecentOrder[];
  recentPayments: DashboardRecentPayment[];
  shop2topup: ProviderResult<AccountInfo>;
  linksEt: ProviderResult<Record<string, unknown>>;
}

/** Everything the /admin overview page needs, fetched in parallel. */
export async function getDashboardStats(): Promise<DashboardStats> {
  await requireAdminSession();

  const [
    totalUsers,
    totalOrders,
    totalProducts,
    activeProducts,
    reviewPayments,
    ordersByStatusRaw,
    verifiedRevenue,
    recentOrdersRaw,
    recentPaymentsRaw,
    shop2topup,
    linksEt,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.order.count(),
    prisma.product.count(),
    prisma.product.count({ where: { isActive: true } }),
    prisma.payment.count({
      where: { status: { in: ["PENDING", "VERIFYING", "MANUAL_REVIEW"] } },
    }),
    prisma.order.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.payment.aggregate({
      where: { status: "VERIFIED" },
      _sum: { amountEtb: true },
    }),
    prisma.order.findMany({
      take: 6,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        reference: true,
        status: true,
        totalAmountEtb: true,
        createdAt: true,
        user: { select: { name: true, username: true, telegramId: true } },
        payment: { select: { status: true } },
      },
    }),
    prisma.payment.findMany({
      where: { status: { in: ["PENDING", "VERIFYING", "MANUAL_REVIEW"] } },
      take: 6,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        amountEtb: true,
        status: true,
        receiptReference: true,
        createdAt: true,
        order: {
          select: {
            reference: true,
            user: { select: { name: true, username: true } },
          },
        },
      },
    }),
    getAccount()
      .then((res) => {
        const data = res as unknown as { account: AccountInfo };
        return { ok: true as const, data: data.account };
      })
      .catch((err) => ({
        ok: false as const,
        error: errorMessage(err, "Couldn't reach shop2topup."),
      })),
    getLinksEtStatus()
      .then((data) => ({
        ok: true as const,
        data: data as Record<string, unknown>,
      }))
      .catch((err) => ({
        ok: false as const,
        error: errorMessage(err, "Couldn't reach links.et."),
      })),
  ]);

  return {
    counts: {
      totalUsers,
      totalOrders,
      totalProducts,
      activeProducts,
      reviewPayments,
    },
    revenueEtb: Number(verifiedRevenue._sum.amountEtb ?? 0),
    ordersByStatus: ordersByStatusRaw.map((row) => ({
      status: row.status,
      count: row._count._all,
    })),
    // serializeDecimals converts Decimal/Date fields to strings at runtime,
    // but its generic signature is an identity type, so it doesn't narrow
    // the compile-time type on its own — cast to the shape we actually
    // hand to the client once serialized.
    recentOrders: serializeDecimals(
      recentOrdersRaw,
    ) as unknown as DashboardRecentOrder[],
    recentPayments: serializeDecimals(
      recentPaymentsRaw,
    ) as unknown as DashboardRecentPayment[],
    shop2topup,
    linksEt,
  };
}

// ─────────────────────────────────────────────
// Users (system-wide)
// ─────────────────────────────────────────────

/** All users with optional text search on name / username / telegramId. */
export async function getAllUsers(search?: string, limit: number = 50) {
  await requireAdminSession();

  const where = search
    ? {
      OR: [
        { name: { contains: search, mode: "insensitive" as const } },
        { username: { contains: search, mode: "insensitive" as const } },
        { telegramId: { contains: search, mode: "insensitive" as const } },
      ],
    }
    : undefined;

  const users = await prisma.user.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      _count: { select: { orders: true, favourites: true } },
    },
  });

  return serializeDecimals(users);
}

// ─────────────────────────────────────────────
// Catalog — Categories (Level 2)
// ─────────────────────────────────────────────

/** All categories with their big-category parent and product counts. */
export async function getAllCategories(bigCategoryId?: string) {
  await requireAdminSession();

  const categories = await prisma.category.findMany({
    where: bigCategoryId ? { bigCategoryId } : undefined,
    orderBy: [{ bigCategoryId: "asc" }, { sortOrder: "asc" }],
    include: {
      bigCategory: { select: { id: true, name: true } },
      _count: { select: { products: true } },
    },
  });

  return serializeDecimals(categories);
}

// ─────────────────────────────────────────────
// Catalog — Products (Level 3)
// ─────────────────────────────────────────────

/** All products with category + big-category breadcrumbs. 
export async function getAllProducts(categoryId?: string) {
  await requireAdminSession();

  const products = await prisma.product.findMany({
    where: categoryId ? { categoryId } : undefined,
    orderBy: [{ categoryId: "asc" }, { sortOrder: "asc" }],
    include: {
      category: {
        select: {
          id: true,
          name: true,
          bigCategory: { select: { id: true, name: true } },
        },
      },
    },
  });

  return serializeDecimals(products);
}
*/

// ─────────────────────────────────────────────
// Orders (system-wide)
// ─────────────────────────────────────────────

/** Recent orders across all users with customer info and payment status. */
// ─────────────────────────────────────────────
// Orders (system-wide)
// ─────────────────────────────────────────────

export interface AdminOrderItem {
  id: string;
  productName: string;
  quantity: number;
  unitPriceEtb: number;
  providerStatus: string | null;
}

export interface AdminOrder {
  id: string;
  reference: string;
  status: OrderStatus;
  totalAmountEtb: number;
  createdAt: string;
  userId: string;
  user: {
    id: string;
    name: string | null;
    username: string | null;
    telegramId: string;
  };
  payment: {
    status: PaymentStatus;
    amountEtb: number;
    verifiedAt: string | null;
  } | null;
  items: AdminOrderItem[];
}

export interface GetAllOrdersParams {
  status?: OrderStatus;
  search?: string;
  limit?: number;
  offset?: number;
}

/**
 * Orders across all users with customer, payment, and item summaries.
 * Supports status filter, text search (reference/customer), and pagination.
 */
export async function getAllOrders(
  params: GetAllOrdersParams = {},
): Promise<{ orders: AdminOrder[]; total: number }> {
  await requireAdminSession();

  const { status, search, limit = 25, offset = 0 } = params;

  const where: Prisma.OrderWhereInput = {};

  if (status) where.status = status;

  if (search) {
    where.OR = [
      { reference: { contains: search, mode: "insensitive" as const } },
      { user: { name: { contains: search, mode: "insensitive" as const } } },
      { user: { username: { contains: search, mode: "insensitive" as const } } },
      {
        user: {
          telegramId: { contains: search, mode: "insensitive" as const },
        },
      },
    ];
  }

  const [orders, total] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
      include: {
        user: {
          select: { id: true, name: true, username: true, telegramId: true },
        },
        payment: {
          select: { status: true, amountEtb: true, verifiedAt: true },
        },
        items: {
          select: {
            id: true,
            productName: true,
            quantity: true,
            unitPriceEtb: true,
            providerStatus: true,
          },
        },
      },
    }),
    prisma.order.count({ where }),
  ]);

  return {
    orders: serializeDecimals(orders) as unknown as AdminOrder[],
    total,
  };
}
// ─────────────────────────────────────────────
// Payments (system-wide)
// ─────────────────────────────────────────────

/** All pending or failed payments requiring manual review (or a specific status). */
export async function getAllPayments(status?: string) {
  await requireAdminSession();

  const payments = await prisma.payment.findMany({
    where: status
      ? { status: status as PaymentStatus }
      : { status: { in: ["PENDING", "VERIFYING", "MANUAL_REVIEW", "FAILED"] } },
    orderBy: { createdAt: "desc" },
    include: {
      order: {
        select: {
          id: true,
          reference: true,
          totalAmountEtb: true,
          user: { select: { name: true, username: true, telegramId: true } },
        },
      },
    },
  });

  return serializeDecimals(payments);
}

// ─────────────────────────────────────────────
// Catalog mutations
// ─────────────────────────────────────────────

const updateBigCategorySchema = z.object({
  id: z.string().min(1),
  isActive: z.boolean().optional(),
  icon: z.string().max(8).optional(), // emoji only
});

/** Toggle a big-category's isActive flag and/or set its icon (emoji only). */
export async function updateBigCategory(
  input: z.infer<typeof updateBigCategorySchema>,
) {
  await requireAdminSession();

  const parsed = updateBigCategorySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: "Invalid big-category update." };
  }

  const { id, ...data } = parsed.data;
  if (Object.keys(data).length === 0) {
    return { ok: false as const, error: "Nothing to update." };
  }

  const updated = await prisma.bigCategory.update({ where: { id }, data });
  revalidatePath("/admin");

  return { ok: true as const, bigCategory: serializeDecimals(updated) };
}

const updateCategorySchema = z.object({
  id: z.string().min(1),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
  icon: z.string().max(8).optional(), // emoji only
});

/** Toggle a category's isActive flag, sortOrder, and/or icon (emoji only). */
export async function updateCategory(
  input: z.infer<typeof updateCategorySchema>,
) {
  await requireAdminSession();

  const parsed = updateCategorySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: "Invalid category update." };
  }

  const { id, ...data } = parsed.data;
  if (Object.keys(data).length === 0) {
    return { ok: false as const, error: "Nothing to update." };
  }

  const updated = await prisma.category.update({ where: { id }, data });
  revalidatePath("/admin");

  return { ok: true as const, category: serializeDecimals(updated) };
}

const updateProductSchema = z.object({
  id: z.string().min(1),
  sellPriceEtb: z.number().positive().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

/** Update a product's retail price (ETB), isActive flag, and/or sortOrder. */
export async function updateProduct(
  input: z.infer<typeof updateProductSchema>,
) {
  await requireAdminSession();

  const parsed = updateProductSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: "Invalid product update." };
  }

  const { id, ...data } = parsed.data;
  if (Object.keys(data).length === 0) {
    return { ok: false as const, error: "Nothing to update." };
  }

  const updated = await prisma.product.update({ where: { id }, data });
  revalidatePath("/admin");

  return { ok: true as const, product: serializeDecimals(updated) };
}

// ─────────────────────────────────────────────
// User details (admin drill-down)
// ─────────────────────────────────────────────

export interface AdminUserDetails {
  user: {
    id: string;
    avatar: string | null;
    telegramId: string;
    username: string | null;
    name: string | null;
    phone: string | null;
    role: UserRole;
    createdAt: string;
  };
  orders: Array<{
    id: string;
    reference: string;
    status: OrderStatus;
    totalAmountEtb: string;
    createdAt: string;
    items: Array<{
      id: string;
      productName: string;
      quantity: number;
      unitPriceEtb: string;
      providerStatus: string | null;
    }>;
    payment: { status: PaymentStatus; amountEtb: string } | null;
  }>;
  payments: Array<{
    id: string;
    amountEtb: string;
    status: PaymentStatus;
    receiptReference: string;
    createdAt: string;
    order: { reference: string };
  }>;
  favourites: Array<{
    id: string;
    createdAt: string;
    product: {
      id: string;
      name: string;
      sellPriceEtb: string;
      isActive: boolean;
      inStock: boolean;
      category: { name: string; bigCategory: { name: string } };
    };
  }>;
}

/** Full drill-down payload for one user. */
export async function getUserDetails(
  userId: string,
): Promise<AdminUserDetails> {
  await requireAdminSession();

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      avatar: true,
      telegramId: true,
      username: true,
      name: true,
      phone: true,
      role: true,
      createdAt: true,
    },
  });

  if (!user) {
    throw new Error("User not found");
  }

  const [orders, payments, favourites] = await Promise.all([
    prisma.order.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        reference: true,
        status: true,
        totalAmountEtb: true,
        createdAt: true,
        items: {
          select: {
            id: true,
            productName: true,
            quantity: true,
            unitPriceEtb: true,
            providerStatus: true,
          },
        },
        payment: { select: { status: true, amountEtb: true } },
      },
    }),
    prisma.payment.findMany({
      where: { order: { userId } },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        amountEtb: true,
        status: true,
        receiptReference: true,
        createdAt: true,
        order: { select: { reference: true } },
      },
    }),
    prisma.favourite.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        createdAt: true,
        product: {
          select: {
            id: true,
            name: true,
            sellPriceEtb: true,
            isActive: true,
            inStock: true,
            category: {
              select: {
                name: true,
                bigCategory: { select: { name: true } },
              },
            },
          },
        },
      },
    }),
  ]);

  return serializeDecimals({
    user,
    orders,
    payments,
    favourites,
  }) as unknown as AdminUserDetails;
}



// ─────────────────────────────────────────────
// Catalog — Products (Level 3, admin browser)
// ─────────────────────────────────────────────

import type { Prisma } from "@/generated/prisma/client";
import type { ProductType } from "@/generated/prisma/enums";

export type AdminProduct = {
  id: string;
  name: string;
  description: string | null;
  productType: ProductType;
  providerItemId: number | null;
  /** Nullable when the reseller account is reloading. */
  providerPriceUsd: number | null;
  sellPriceEtb: number;
  isActive: boolean;
  inStock: boolean;
  sortOrder: number;
  lastSyncedAt: string | null;
  createdAt: string;
  updatedAt: string;

  category: {
    id: string;
    name: string;
    bigCategoryId: string;
    bigCategory: {
      id: string;
      name: string;
      icon: string | null;
    };
  };

  _count: {
    orderItems: number;
    favourites: number;
    priceHistory: number;
  };
};

export type CatalogFilterOption = {
  id: string;
  name: string;
  bigCategoryId?: string;
};

/**
 * Level-3 products for the admin browser, with the full breadcrumb
 * (BigCategory → Category → Product) in one query.
 */
export async function getAllProducts(params: {
  query?: string;
  bigCategoryId?: string;
  categoryId?: string;
}): Promise<AdminProduct[]> {
  await requireAdminSession();

  const { query, bigCategoryId, categoryId } = params;

  const where: Prisma.ProductWhereInput = {};

  if (query) {
    where.OR = [
      { name: { contains: query, mode: "insensitive" } },
      { description: { contains: query, mode: "insensitive" } },
      { category: { name: { contains: query, mode: "insensitive" } } },
      {
        category: {
          bigCategory: { name: { contains: query, mode: "insensitive" } },
        },
      },
    ];
  }

  if (categoryId) {
    where.categoryId = categoryId;
  } else if (bigCategoryId) {
    where.category = { bigCategoryId };
  }

  const products = await prisma.product.findMany({
    where,
    include: {
      category: {
        include: {
          bigCategory: true,
        },
      },
      _count: {
        select: {
          orderItems: true,
          favourites: true,
          priceHistory: true,
        },
      },
    },
    orderBy: [
      { category: { bigCategory: { sortOrder: "asc" } } },
      { category: { sortOrder: "asc" } },
      { sortOrder: "asc" },
      { createdAt: "desc" },
    ],
  });

  return serializeDecimals(products) as unknown as AdminProduct[];
}

/** Big categories + categories used to build the cascading filter dropdowns. */
export async function getCatalogFilterOptions(): Promise<{
  bigCategories: CatalogFilterOption[];
  categories: CatalogFilterOption[];
}> {
  await requireAdminSession();

  const [bigCategories, categories] = await Promise.all([
    prisma.bigCategory.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true },
    }),
    prisma.category.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true, bigCategoryId: true },
    }),
  ]);

  return { bigCategories, categories };
}