"use server";

import prisma from "@/lib/prisma";
import { randomUUID } from "node:crypto";
import { requireAdmin } from "@/lib/auth/get-user";
import { serializeDecimals } from "@/lib/utils";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  getAccount,
  createOrder as createShopOrder,
  getBigCategories,
  getCategories,
  getSubCategories,
  listOrders,
  getSubCategoryPrice,
  type AccountInfo,
  type BigCategory,
  type Category,
  type SubCategory,
  type OrderItem,
} from "@/lib/shop2topup";
import { getStatus as getLinksEtStatus } from "@/lib/payment";
import type {
  OrderStatus,
  PaymentStatus,
  PaymentProvider,
  ProductType,
  UserRole,
  ManualOrderStatus,
} from "@/generated/prisma/enums";
import { Prisma } from "@/generated/prisma/client";
import { refundedReceiptIdentifier } from "@/lib/receipt-redaction";
import { ensureProviderCanCover, invalidateProviderBalanceCache } from "@/lib/provider-balance";
import { bot } from "@/bot/bot";
import { getProfitMonitoring, type ProfitMonitoring } from "@/lib/profit-monitoring";
import { countTelegramCharacters, notifyManualOrderStatusChange, notifyOrderStatusChange, sanitizeTelegramHtml } from "@/lib/telegram";
import { checkLowBalanceAndAlertAdmins } from "@/lib/low-balance-alerts";
import { createGTopupFreeFireOrder, getGTopupOrderId, isGTopupCreationUncertain, isGTopupFreeFireEligible } from "@/lib/gtopup-fulfillment";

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
// Catalog — Products (Level 3, admin browser)
// ─────────────────────────────────────────────

export type AdminProduct = {
  id: string;
  name: string;
  description: string | null;
  productType: ProductType;
  providerItemId: number | null;
  /** Nullable when the reseller account is reloading. */
  providerPriceUsd: number | null;
  priceUpdatedAt: string | null;
  sellPriceEtb: number;
  isActive: boolean;
  inStock: boolean;
  sortOrder: number;
  providerResponse: unknown;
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
  };
};

// ─────────────────────────────────────────────
// Dashboard — the /admin overview page
// ─────────────────────────────────────────────

export interface DashboardCounts {
  totalUsers: number;
  totalOrders: number;
  totalProducts: number;
  activeProducts: number;
  reviewPayments: number;
  totalManualOrders: number;
  pendingManualOrders: number;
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
  user: { avatar: string | null; name: string | null; username: string | null; telegramId: string };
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
    user: { avatar: string | null; name: string | null; username: string | null; telegramId: string };
  } | null;
  manualOrder: {
    reference: string;
    productName: string;
    user: { avatar: string | null; name: string | null; username: string | null; telegramId: string };
  } | null;
}

export type ProviderResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export interface DashboardStats {
  counts: DashboardCounts;
  orderTimeWindows: { today: number; yesterday: number; thisWeek: number; thisMonth: number };
  revenueEtb: number;
  ordersByStatus: DashboardOrderStatusBreakdown[];
  recentOrders: DashboardRecentOrder[];
  recentPayments: DashboardRecentPayment[];
  shop2topup: ProviderResult<AccountInfo>;
  linksEt: ProviderResult<Record<string, unknown>>;
  profitMonitoring: ProviderResult<ProfitMonitoring>;
}

/** Race a promise against a hard timeout. Prevents a slow provider from
 *  hanging the whole dashboard request. */
function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string,
): Promise<ProviderResult<T>> {
  return Promise.race([
    promise.then(
      (data): ProviderResult<T> => ({ ok: true, data }),
      (err): ProviderResult<T> => ({
        ok: false,
        error: errorMessage(err, `Couldn't reach ${label}.`),
      }),
    ),
    new Promise<ProviderResult<T>>((resolve) =>
      setTimeout(
        () => resolve({ ok: false, error: `${label} timed out.` }),
        ms,
      ),
    ),
  ]);
}

/** Everything the /admin overview page needs, fetched in parallel. */
export async function getDashboardStats(): Promise<DashboardStats> {
  await requireAdminSession();

  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const tomorrowStart = new Date(todayStart);
  tomorrowStart.setDate(tomorrowStart.getDate() + 1);
  const yesterdayStart = new Date(todayStart);
  yesterdayStart.setDate(yesterdayStart.getDate() - 1);
  const weekStart = new Date(todayStart);
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const monthStart = new Date(todayStart.getFullYear(), todayStart.getMonth(), 1);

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
    profitMonitoring,
    totalManualOrders,
    pendingManualOrders,
    ordersToday,
    ordersYesterday,
    ordersThisWeek,
    ordersThisMonth,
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
      take: 5,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        reference: true,
        status: true,
        totalAmountEtb: true,
        createdAt: true,
        user: { select: { avatar: true, name: true, username: true, telegramId: true } },
        payment: { select: { status: true } },
      },
    }),
    prisma.payment.findMany({
      where: { status: { in: ["PENDING", "VERIFYING", "MANUAL_REVIEW"] } },
      take: 5,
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
            user: { select: { avatar: true, name: true, username: true, telegramId: true } },
          },
        },
        manualOrder: {
          select: {
            reference: true,
            productName: true,
            user: { select: { avatar: true, name: true, username: true, telegramId: true } },
          },
        },
      },
    }),
    // External providers — hard timeout so a downed API can't hang the page.
    withTimeout(
      (async () => {
        const res = await getAccount();
        return (res as unknown as { account: AccountInfo }).account;
      })(),
      4_000,
      "shop2topup",
    ),
    withTimeout(
      getLinksEtStatus() as Promise<Record<string, unknown>>,
      4_000,
      "links.et",
    ),
    withTimeout(getProfitMonitoring(), 5_000, "profit monitoring"),
    prisma.manualOrder.count(),
    prisma.manualOrder.count({ where: { status: { in: ["PAID", "PROCESSING"] } } }),
    prisma.order.count({ where: { createdAt: { gte: todayStart, lt: tomorrowStart } } }),
    prisma.order.count({ where: { createdAt: { gte: yesterdayStart, lt: todayStart } } }),
    prisma.order.count({ where: { createdAt: { gte: weekStart, lt: tomorrowStart } } }),
    prisma.order.count({ where: { createdAt: { gte: monthStart, lt: tomorrowStart } } }),
  ]);

  // Fire-and-forget: alert admins if the provider wallet crossed a low
  // threshold ($5 / $3 / $1.50). Never blocks or fails the dashboard.
  void checkLowBalanceAndAlertAdmins().catch(() => undefined);

  return {
    orderTimeWindows: {
      today: ordersToday,
      yesterday: ordersYesterday,
      thisWeek: ordersThisWeek,
      thisMonth: ordersThisMonth,
    },
    counts: {
      totalUsers,
      totalOrders,
      totalProducts,
      activeProducts,
      reviewPayments,
      totalManualOrders,
      pendingManualOrders,
    },
    revenueEtb: Number(verifiedRevenue._sum.amountEtb ?? 0),
    ordersByStatus: ordersByStatusRaw.map((row) => ({
      status: row.status,
      count: row._count._all,
    })),
    recentOrders: serializeDecimals(
      recentOrdersRaw,
    ) as unknown as DashboardRecentOrder[],
    recentPayments: serializeDecimals(
      recentPaymentsRaw,
    ) as unknown as DashboardRecentPayment[],
    shop2topup,
    linksEt,
    profitMonitoring,
  } as DashboardStats;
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
    : {};

  const users = await prisma.user.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      _count: { select: { orders: true, manualOrders: true, favourites: true } },
    },
  });

  return serializeDecimals(users);
}

/** Paginated users for the admin users page (keeps the old getAllUsers API). */
export async function getAllUsersPaginated(params: {
  search?: string;
  page?: number;
  pageSize?: number;
} = {}) {
  await requireAdminSession();
  const page = Math.max(1, Math.trunc(params.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Math.trunc(params.pageSize ?? 50)));
  const search = params.search?.trim() || undefined;
  const where = search
    ? {
        OR: [
          { name: { contains: search, mode: "insensitive" as const } },
          { username: { contains: search, mode: "insensitive" as const } },
          { telegramId: { contains: search, mode: "insensitive" as const } },
        ],
      }
    : {};
  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { _count: { select: { orders: true, manualOrders: true, favourites: true } } },
    }),
    prisma.user.count({ where }),
  ]);
  return {
    users: serializeDecimals(users),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

/** All accounts invited by a user; available to admins only. */
export async function getUserReferrals(userId: string) {
  await requireAdminSession();
  const referrals = await prisma.user.findMany({
    where: { referredById: userId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      avatar: true,
      telegramId: true,
      username: true,
      name: true,
      createdAt: true,
    },
  });
  return referrals.map((referral) => ({
    ...referral,
    createdAt: referral.createdAt.toISOString(),
  }));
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
// Orders (system-wide)
// ─────────────────────────────────────────────

export interface AdminVoucher {
  id: string;
  code: string;
  serialNumber: string | null;
  expiryDate: string | null;
  deliveredAt: string | null;
}

export interface AdminOrderItem {
  id: string;
  orderId: string;
  productId: string;

  // Immutable snapshot
  productName: string;
  categoryName: string;
  bigCategoryName: string;

  // Player
  playerId: string | null;
  serverId: string | null;
  requirements: unknown;
  playerName: string | null;
  playerRegion: string | null;

  // Your money (ETB)
  quantity: number;
  unitPriceEtb: number;

  // Provider money & identity (USD)
  providerOrderId: string | null;
  providerStatus: string | null;
  expectedUnitPriceUsd: number | null;
  providerUnitPriceUsd: number | null;
  providerChargedUsd: number | null;

  lastPolledAt: string | null;
  providerResponse: unknown;

  product: {
    providerItemId: number | null;
    category: { providerId: number | null; bigCategory: { providerId: number | null } };
  };
  vouchers: AdminVoucher[];

  createdAt: string;
  updatedAt: string;
}

export interface AdminOrder {
  id: string;
  reference: string;
  status: OrderStatus;
  totalAmountEtb: number;
  createdAt: string;
  updatedAt: string;
  userId: string;
  user: {
    id: string;
    avatar: string | null;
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

const ADMIN_ORDER_ITEM_SELECT = {
  id: true,
  orderId: true,
  productId: true,
  productName: true,
  categoryName: true,
  bigCategoryName: true,
  playerId: true,
  serverId: true,
  requirements: true,
  playerName: true,
  playerRegion: true,
  quantity: true,
  unitPriceEtb: true,
  providerOrderId: true,
  providerStatus: true,
  expectedUnitPriceUsd: true,
  providerUnitPriceUsd: true,
  providerChargedUsd: true,
  lastPolledAt: true,
  providerResponse: true,
  createdAt: true,
  updatedAt: true,
  product: {
    select: {
      providerItemId: true,
      category: {
        select: {
          providerId: true,
          bigCategory: { select: { providerId: true } },
        },
      },
    },
  },
  vouchers: {
    select: {
      id: true,
      code: true,
      serialNumber: true,
      expiryDate: true,
      deliveredAt: true,
    },
  },
} as const;

/**
 * Orders across all users with customer, payment, and full item details
 * (player info, provider money, sub-transactions, vouchers).
 */
export async function getAllOrders(
  params: GetAllOrdersParams = {},
): Promise<{ orders: AdminOrder[]; total: number }> {
  await requireAdminSession();

  const { status, search, limit = 50, offset = 0 } = params;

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
          select: { id: true, avatar: true, name: true, username: true, telegramId: true },
        },
        payment: {
          select: { status: true, amountEtb: true, verifiedAt: true },
        },
        items: { select: ADMIN_ORDER_ITEM_SELECT },
      },
    }),
    prisma.order.count({ where }),
  ]);

  return {
    orders: serializeDecimals(orders) as unknown as AdminOrder[],
    total,
  };
}

const retryShopOrderSchema = z.object({ orderId: z.string().min(1) });

/**
 * Retry provider fulfillment for one paid order after an admin confirms the
 * action. Only failed/manual-review/refunded orders with a verified payment
 * and one safe-to-retry item are accepted. An atomic status transition blocks
 * duplicate admin clicks while the external request is in flight.
 */
export async function retryShop2TopupOrder(input: { orderId: string }) {
  await requireAdminSession();

  const parsed = retryShopOrderSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Invalid order." };

  const order = await prisma.order.findUnique({
    where: { id: parsed.data.orderId },
    include: {
      payment: true,
      items: {
        include: {
          product: { include: { category: { include: { bigCategory: true } } } },
          vouchers: true,
        },
      },
    },
  });
  if (!order) return { ok: false as const, error: "Order not found." };
  if (!["MANUAL_REVIEW", "FAILED", "REFUNDED"].includes(order.status)) {
    return { ok: false as const, error: "This order is not in a retryable state." };
  }
  if (order.payment?.status !== "VERIFIED") {
    return { ok: false as const, error: "A verified customer payment is required." };
  }
  if (order.items.length !== 1) {
    return { ok: false as const, error: "Only single-item orders can be retried safely." };
  }

  const item = order.items[0]!;
  if (item.providerStatus === "COMPLETED" || item.providerStatus === "PENDING" || item.providerStatus === "PARTIAL") {
    return { ok: false as const, error: "The provider order is completed, pending, or partially fulfilled; retry is blocked to prevent duplicate delivery." };
  }
  if (item.vouchers.some((voucher) => voucher.deliveredAt !== null)) {
    return { ok: false as const, error: "A voucher was already delivered; retry is blocked." };
  }
  if (isGTopupCreationUncertain(item.providerResponse)) {
    return { ok: false as const, error: "A GTopup request may still have been accepted. Reconcile it before retrying with another provider." };
  }
  if (!item.product.providerItemId) {
    return { ok: false as const, error: "This product has no Shop2Topup catalog item ID." };
  }

  const startsNewProviderAttempt =
    !item.providerOrderId || getGTopupOrderId(item.providerResponse) !== null || order.status === "REFUNDED" || item.providerStatus === "REFUNDED";
  if (startsNewProviderAttempt && ["PENDING", "PARTIAL", "COMPLETED"].includes(item.providerStatus ?? "")) {
    return { ok: false as const, error: "The previous provider attempt is not settled; retry is blocked." };
  }

  const unitCost = item.product.providerPriceUsd ?? item.expectedUnitPriceUsd;
  const requiredUsd = unitCost ? unitCost.mul(item.quantity).toString() : null;
  invalidateProviderBalanceCache();
  const balance = await ensureProviderCanCover(requiredUsd);
  if (!balance.ok) return { ok: false as const, error: balance.error };
  if (balance.requiresManualReview) {
    return {
      ok: false as const,
      error: `Shop2Topup wallet is short by $${balance.shortfallUsd ?? "an unknown amount"}. Replenish the supplier wallet, then retry.`,
    };
  }

  const providerOrderId = startsNewProviderAttempt
    ? randomUUID()
    : item.providerOrderId!;
  const attemptedAt = new Date();
  const retryHistory = startsNewProviderAttempt
    ? {
      previousProviderOrderId: item.providerOrderId,
      previousProviderStatus: item.providerStatus,
      previousProviderResponse: item.providerResponse ?? null,
      retriedAt: attemptedAt.toISOString(),
    }
    : null;

  try {
    const locked = await prisma.$transaction(async (tx) => {
      const changed = await tx.order.updateMany({
        where: { id: order.id, status: order.status },
        data: { status: "PROCESSING" },
      });
      if (changed.count !== 1) return false;

      await tx.orderItem.update({
        where: { id: item.id },
        data: {
          providerOrderId,
          providerStatus: null,
          providerChargedUsd: null,
          providerUnitPriceUsd: null,
          ...(retryHistory
            ? { providerResponse: retryHistory as Prisma.InputJsonValue }
            : {}),
        },
      });
      return true;
    });
    if (!locked) {
      return { ok: false as const, error: "The order changed while you were preparing the retry. Refresh and review its current status." };
    }

    invalidateProviderBalanceCache();
    const requirements = item.requirements && typeof item.requirements === "object"
      ? item.requirements as Record<string, string>
      : {};
    const providerResponse = await createShopOrder({
      order_id: providerOrderId,
      sub_category_id: item.product.providerItemId,
      quantity: item.quantity,
      requirements,
      expected_unit_price: item.expectedUnitPriceUsd?.toString(),
    });
    const providerOrder = (providerResponse as unknown as {
      order?: {
        status?: string;
        charged_amount?: string;
        vouchers?: Array<{ code: string; serial_number?: string; expiry_date?: string }>;
      };
    }).order;
    if (!providerOrder?.status) {
      throw new Error("Shop2Topup returned no order status. Refresh the order before trying again.");
    }

    const providerStatus = providerOrder.status;
    const chargedAmount = providerOrder.charged_amount;
    const unitPrice = chargedAmount
      ? (Number(chargedAmount) / item.quantity).toFixed(6)
      : {};
    const storedResponse = retryHistory
      ? { currentAttempt: providerOrder, previousAttempt: retryHistory }
      : providerOrder;

    if (providerStatus === "completed") {
      await prisma.orderItem.update({
        where: { id: item.id },
        data: {
          providerStatus: "COMPLETED",
          providerChargedUsd: chargedAmount,
          providerUnitPriceUsd: unitPrice,
          providerResponse: storedResponse as Prisma.InputJsonValue,
        },
      });
      if (providerOrder.vouchers?.length) {
        await prisma.voucherCode.createMany({
          data: providerOrder.vouchers.map((voucher) => ({
            orderItemId: item.id,
            code: voucher.code,
            serialNumber: voucher.serial_number ?? null,
            expiryDate: voucher.expiry_date ? new Date(voucher.expiry_date) : null,
            deliveredAt: new Date(),
          })),
          skipDuplicates: true,
        });
      }
      await prisma.order.update({ where: { id: order.id }, data: { status: "COMPLETED" } });
    } else if (providerStatus === "refunded") {
      await prisma.orderItem.update({
        where: { id: item.id },
        data: {
          providerStatus: "REFUNDED",
          providerChargedUsd: chargedAmount,
          providerResponse: storedResponse as Prisma.InputJsonValue,
        },
      });
      await prisma.order.update({ where: { id: order.id }, data: { status: "REFUNDED" } });
      const payment = await prisma.payment.findUnique({
        where: { orderId: order.id },
        select: { id: true, receiptReference: true },
      });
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
          providerChargedUsd: chargedAmount,
          providerResponse: storedResponse as Prisma.InputJsonValue,
        },
      });
      await prisma.order.update({ where: { id: order.id }, data: { status: "PARTIALLY_REFUNDED" } });
    } else {
      await prisma.orderItem.update({
        where: { id: item.id },
        data: {
          providerStatus: "PENDING",
          providerChargedUsd: chargedAmount,
          providerUnitPriceUsd: unitPrice,
          providerResponse: storedResponse as Prisma.InputJsonValue,
        },
      });
      await prisma.order.update({ where: { id: order.id }, data: { status: "PROCESSING" } });
    }

    invalidateProviderBalanceCache();
    revalidatePath("/admin/orders");
    revalidatePath("/orders");
    revalidatePath("/payments");
    return { ok: true as const, status: providerStatus };
  } catch (err) {
    const message = errorMessage(err, "Shop2Topup retry failed.");
    const stillInFlight = await prisma.$transaction(async (tx) => {
      const changed = await tx.order.updateMany({
        where: { id: order.id, status: "PROCESSING" },
        data: { status: "MANUAL_REVIEW" },
      });
      if (changed.count !== 1) return false;
      await tx.orderItem.updateMany({
        where: { id: item.id, providerOrderId },
        data: {
          providerResponse: {
            error: message,
            retryable: true,
            providerOrderId,
            at: new Date().toISOString(),
            ...(retryHistory ? { previousAttempt: retryHistory } : {}),
          },
        },
      });
      return true;
    });
    revalidatePath("/admin/orders");
    revalidatePath("/orders");
    return {
      ok: false as const,
      error: stillInFlight ? message : "The order status changed while the provider request was in progress. Refresh before taking further action.",
    };
  }
}

/** Admin-only retry through the mapped Free Fire fallback provider. */
export async function retryGTopupOrder(input: { orderId: string }) {
  await requireAdminSession();
  const parsed = retryShopOrderSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Invalid order." };

  const order = await prisma.order.findUnique({
    where: { id: parsed.data.orderId },
    include: {
      payment: true,
      items: {
        include: {
          product: { include: { category: { include: { bigCategory: true } } } },
          vouchers: true,
        },
      },
    },
  });
  if (!order) return { ok: false as const, error: "Order not found." };
  if (!["MANUAL_REVIEW", "FAILED", "REFUNDED"].includes(order.status)) {
    return { ok: false as const, error: "This order is not in a retryable state." };
  }
  if (order.payment?.status !== "VERIFIED") {
    return { ok: false as const, error: "A verified customer payment is required." };
  }
  if (order.items.length !== 1) return { ok: false as const, error: "Only single-item orders can be retried safely." };

  const item = order.items[0]!;
  if (item.providerStatus === "COMPLETED" || item.providerStatus === "PENDING" || item.providerStatus === "PARTIAL") {
    return { ok: false as const, error: "The existing provider order is completed, pending, or partially fulfilled." };
  }
  if (item.vouchers.some((voucher) => voucher.deliveredAt !== null)) {
    return { ok: false as const, error: "A voucher was already delivered; retry is blocked." };
  }
  if (isGTopupCreationUncertain(item.providerResponse)) {
    return { ok: false as const, error: "A previous top-up request may have been accepted. Reconcile it manually before retrying to prevent duplicate delivery." };
  }

  const product = item.product;
  const eligible = isGTopupFreeFireEligible({
    bigCategoryProviderId: product.category.bigCategory.providerId,
    categoryProviderId: product.category.providerId,
    providerItemId: product.providerItemId,
  });
  if (!eligible) return { ok: false as const, error: "This product is not eligible for the mapped Free Fire retry." };
  if (item.quantity !== 1) return { ok: false as const, error: "Only a single package can be retried safely." };

  const priorResponse = item.providerResponse;
  const locked = await prisma.$transaction(async (tx) => {
    const changed = await tx.order.updateMany({ where: { id: order.id, status: order.status }, data: { status: "PROCESSING" } });
    if (changed.count !== 1) return false;
    await tx.orderItem.update({
      where: { id: item.id },
      data: {
        providerStatus: null,
        providerResponse: {
          provider: "gtopup",
          adminAttempt: { state: "creating", startedAt: new Date().toISOString() },
          previousAttempt: priorResponse ?? null,
        } as Prisma.InputJsonValue,
      },
    });
    return true;
  });
  if (!locked) return { ok: false as const, error: "The order changed while preparing the retry. Refresh and review its current status." };

  const result = await createGTopupFreeFireOrder({
    bigCategoryProviderId: product.category.bigCategory.providerId,
    categoryProviderId: product.category.providerId,
    providerItemId: product.providerItemId,
    playerId: item.playerId,
    quantity: item.quantity,
  });

  if (!result.ok) {
    const uncertain = result.uncertain;
    await prisma.$transaction([
      prisma.orderItem.update({
        where: { id: item.id },
        data: {
          providerResponse: {
            provider: "gtopup",
            error: result.error,
            code: result.code ?? null,
            creationUncertain: uncertain,
            at: new Date().toISOString(),
            previousAttempt: priorResponse ?? null,
          } as Prisma.InputJsonValue,
        },
      }),
      prisma.order.update({ where: { id: order.id }, data: { status: "MANUAL_REVIEW" } }),
    ]);
    await notifyOrderStatusChange(order.id, "MANUAL_REVIEW", "PROCESSING");
    revalidatePath("/admin/orders");
    revalidatePath("/orders");
    return { ok: false as const, error: uncertain ? `${result.error} Do not retry until the provider request has been reconciled.` : result.error };
  }

  const response = result.response;
  const finalStatus = response.status === "completed" ? "COMPLETED" as const : response.status === "failed" ? "MANUAL_REVIEW" as const : "PROCESSING" as const;
  await prisma.$transaction([
    prisma.orderItem.update({
      where: { id: item.id },
      data: {
        providerOrderId: response.orderId,
        providerStatus: response.status === "completed" ? "COMPLETED" : response.status === "pending" ? "PENDING" : null,
        providerResponse: {
          provider: "gtopup",
          gtopupOrderId: response.orderId,
          packageId: result.packageId,
          packageName: result.packageName,
          gtopup: response,
          previousAttempt: priorResponse ?? null,
        } as Prisma.InputJsonValue,
      },
    }),
    prisma.order.update({ where: { id: order.id }, data: { status: finalStatus } }),
  ]);
  await notifyOrderStatusChange(order.id, finalStatus, "PROCESSING");
  revalidatePath("/admin/orders");
  revalidatePath("/orders");
  revalidatePath("/payments");
  return { ok: true as const, status: response.status };
}

// ─────────────────────────────────────────────
// Payments (system-wide)
// ─────────────────────────────────────────────

/**
 * Filter for the payments list:
 * - "needs_review" → PENDING | VERIFYING | MANUAL_REVIEW | FAILED  (default)
 * - "all"          → no status filter
 * - PaymentStatus  → one specific status
 */
export type PaymentsFilter = "needs_review" | "all" | PaymentStatus;

export interface AdminPayment {
  id: string;
  amountEtb: number;
  status: PaymentStatus;
  paymentProvider: PaymentProvider;
  receiptReference: string;
  verificationAttempts: number;
  verifiedAt: string | null;
  failureReason: string | null;
  createdAt: string;
  updatedAt: string;
  orderId: string | null;
  manualOrderId: string | null;
  kind: "order" | "manual";
  order: {
    id: string;
    reference: string;
    status: OrderStatus;
    totalAmountEtb: number;
    user: {
      id: string;
      avatar: string | null;
      name: string | null;
      username: string | null;
      telegramId: string;
    };
  } | null;
  manualOrder: {
    id: string;
    reference: string;
    status: ManualOrderStatus;
    totalAmountEtb: number;
    productName: string;
    user: {
      id: string;
      avatar: string | null;
      name: string | null;
      username: string | null;
      telegramId: string;
    };
  } | null;
}

export interface AdminPaymentDetails extends AdminPayment {
  providerRaw: unknown;
  order: (AdminPayment["order"] & {
    createdAt: string;
    items: AdminOrderItem[];
  }) | null;
  manualOrder: (AdminPayment["manualOrder"] & {
    createdAt: string;
    quantity: number;
    unitPriceEtb: number;
    email: string | null;
    username: string | null;
    password: string | null;
    adminNote: string | null;
  }) | null;
}

export interface GetAllPaymentsParams {
  filter?: PaymentsFilter;
  search?: string;
  limit?: number;
  offset?: number;
}

export interface PaymentStatusCounts {
  PENDING: number;
  VERIFYING: number;
  VERIFIED: number;
  MANUAL_REVIEW: number;
  FAILED: number;
}

const NEEDS_REVIEW_STATUSES: PaymentStatus[] = [
  "PENDING",
  "VERIFYING",
  "MANUAL_REVIEW",
  "FAILED",
];

/** Paginated payment list with filter + text search. */
export async function getAllPayments(
  params: GetAllPaymentsParams = {},
): Promise<{ payments: AdminPayment[]; total: number }> {
  await requireAdminSession();

  const { filter = "needs_review", search, limit = 50, offset = 0 } = params;

  let statusFilter: PaymentStatus | PaymentStatus[] | undefined;
  if (filter === "needs_review") {
    statusFilter = NEEDS_REVIEW_STATUSES;
  } else if (filter === "all") {
    statusFilter = undefined;
  } else {
    statusFilter = filter;
  }

  const where: Prisma.PaymentWhereInput = {};

  if (statusFilter) {
    where.status = Array.isArray(statusFilter)
      ? { in: statusFilter }
      : statusFilter;
  }

  if (search) {
    where.OR = [
      { receiptReference: { contains: search, mode: "insensitive" } },
      { order: { reference: { contains: search, mode: "insensitive" } } },
      { order: { user: { name: { contains: search, mode: "insensitive" } } } },
      {
        order: {
          user: { username: { contains: search, mode: "insensitive" } },
        },
      },
      {
        order: {
          user: { telegramId: { contains: search, mode: "insensitive" } },
        },
      },
      { manualOrder: { reference: { contains: search, mode: "insensitive" } } },
      { manualOrder: { productName: { contains: search, mode: "insensitive" } } },
      { manualOrder: { user: { name: { contains: search, mode: "insensitive" } } } },
      { manualOrder: { user: { username: { contains: search, mode: "insensitive" } } } },
      { manualOrder: { user: { telegramId: { contains: search, mode: "insensitive" } } } },
    ];
  }

  const [payments, total] = await Promise.all([
    prisma.payment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
      select: {
        id: true,
        amountEtb: true,
        status: true,
        paymentProvider: true,
        receiptReference: true,
        verificationAttempts: true,
        verifiedAt: true,
        failureReason: true,
        createdAt: true,
        updatedAt: true,
        order: {
          select: {
            id: true,
            reference: true,
            status: true,
            totalAmountEtb: true,
            user: {
              select: {
                id: true,
                avatar: true,
                name: true,
                username: true,
                telegramId: true,
              },
            },
          },
        },
        manualOrder: {
          select: {
            id: true,
            reference: true,
            status: true,
            totalAmountEtb: true,
            productName: true,
            user: {
              select: {
                id: true,
                avatar: true,
                name: true,
                username: true,
                telegramId: true,
              },
            },
          },
        },
      },
    }),
    prisma.payment.count({ where }),
  ]);

  const serialized = serializeDecimals(payments) as unknown as Array<
    Omit<AdminPayment, "kind"> & { orderId: string | null; manualOrderId: string | null }
  >;
  return {
    payments: serialized.map((p) => ({
      ...p,
      kind: p.manualOrder ? ("manual" as const) : ("order" as const),
    })),
    total,
  };
}

/** Full payment record with the linked order and its items. */
export async function getPaymentDetails(
  paymentId: string,
): Promise<AdminPaymentDetails> {
  await requireAdminSession();

  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    select: {
      id: true,
      amountEtb: true,
      status: true,
      paymentProvider: true,
      receiptReference: true,
      verificationAttempts: true,
      verifiedAt: true,
      failureReason: true,
      providerRaw: true,
      createdAt: true,
      updatedAt: true,
      order: {
        select: {
          id: true,
          reference: true,
          status: true,
          totalAmountEtb: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              avatar: true,
              name: true,
              username: true,
              telegramId: true,
            },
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
      },
      manualOrder: {
        select: {
          id: true,
          reference: true,
          status: true,
          totalAmountEtb: true,
          productName: true,
          quantity: true,
          unitPriceEtb: true,
          email: true,
          username: true,
          password: true,
          adminNote: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              avatar: true,
              name: true,
              username: true,
              telegramId: true,
            },
          },
        },
      },
    },
  });

  if (!payment) throw new Error("Payment not found.");

  const serialized = serializeDecimals(payment) as unknown as AdminPaymentDetails;
  return {
    ...serialized,
    kind: serialized.manualOrder ? ("manual" as const) : ("order" as const),
  };
}

/** Counts per payment status, for the stat pills at the top of the page. */
export async function getPaymentStatusCounts(): Promise<PaymentStatusCounts> {
  await requireAdminSession();

  const rows = await prisma.payment.groupBy({
    by: ["status"],
    _count: { _all: true },
  });

  const counts: PaymentStatusCounts = {
    PENDING: 0,
    VERIFYING: 0,
    VERIFIED: 0,
    MANUAL_REVIEW: 0,
    FAILED: 0,
  };

  for (const row of rows) {
    counts[row.status] = row._count._all;
  }

  return counts;
}

const verifyPaymentSchema = z.object({
  paymentId: z.string().min(1),
});

/**
 * Manually approve a payment. Sets the payment to VERIFIED (with `verifiedAt`)
 * and flips the linked order to PAID.
 */
export async function verifyPaymentManually(
  input: z.infer<typeof verifyPaymentSchema>,
) {
  await requireAdminSession();

  const parsed = verifyPaymentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: "Invalid payment id." };
  }

  const payment = await prisma.payment.findUnique({
    where: { id: parsed.data.paymentId },
    select: { id: true, status: true, orderId: true, manualOrderId: true },
  });

  if (!payment) {
    return { ok: false as const, error: "Payment not found." };
  }
  if (payment.status === "VERIFIED") {
    return { ok: false as const, error: "Payment is already verified." };
  }

  const manualBefore = payment.manualOrderId
    ? await prisma.manualOrder.findUnique({ where: { id: payment.manualOrderId }, select: { status: true } })
    : null;
  await prisma.$transaction(async (tx) => {
    await tx.payment.update({
      where: { id: payment.id },
      data: { status: "VERIFIED", verifiedAt: new Date(), failureReason: null },
    });
    if (payment.orderId) {
      await tx.order.update({ where: { id: payment.orderId }, data: { status: "PAID" } });
    } else if (payment.manualOrderId) {
      await tx.manualOrder.update({ where: { id: payment.manualOrderId }, data: { status: "PAID" } });
    }
  });
  if (payment.manualOrderId) {
    await notifyManualOrderStatusChange(payment.manualOrderId, "PAID", manualBefore?.status ?? null);
  }

  revalidatePath("/admin/payments");
  revalidatePath("/admin/orders");
  revalidatePath("/admin/manual-orders");

  return { ok: true as const };
}

const rejectPaymentSchema = z.object({
  paymentId: z.string().min(1),
  reason: z.string().trim().min(1, "Reason is required.").max(500),
});

/**
 * Manually reject a payment. Sets the payment to FAILED with a reason and
 * cancels the linked order.
 */
export async function rejectPaymentManually(
  input: z.infer<typeof rejectPaymentSchema>,
) {
  await requireAdminSession();

  const parsed = rejectPaymentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Invalid input.",
    };
  }

  const payment = await prisma.payment.findUnique({
    where: { id: parsed.data.paymentId },
    select: { id: true, status: true, orderId: true, manualOrderId: true },
  });

  if (!payment) {
    return { ok: false as const, error: "Payment not found." };
  }
  if (payment.status === "VERIFIED") {
    return {
      ok: false as const,
      error: "Cannot reject an already verified payment.",
    };
  }

  const manualBefore = payment.manualOrderId
    ? await prisma.manualOrder.findUnique({ where: { id: payment.manualOrderId }, select: { status: true } })
    : null;
  await prisma.$transaction(async (tx) => {
    await tx.payment.update({
      where: { id: payment.id },
      data: { status: "FAILED", failureReason: parsed.data.reason },
    });
    if (payment.orderId) {
      await tx.order.update({ where: { id: payment.orderId }, data: { status: "CANCELLED" } });
    } else if (payment.manualOrderId) {
      await tx.manualOrder.update({ where: { id: payment.manualOrderId }, data: { status: "FAILED" } });
    }
  });
  if (payment.manualOrderId) {
    await notifyManualOrderStatusChange(payment.manualOrderId, "FAILED", manualBefore?.status ?? null);
  }

  revalidatePath("/admin/payments");
  revalidatePath("/admin/orders");
  revalidatePath("/admin/manual-orders");

  return { ok: true as const };
}

// ─────────────────────────────────────────────
// Catalog mutations
// ─────────────────────────────────────────────

const catalogDeleteSchema = z.object({ id: z.string().min(1) });

export async function deleteCategory(input: { id: string }) {
  await requireAdminSession();
  const parsed = catalogDeleteSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Invalid category." };
  try {
    await prisma.$transaction(async (tx) => {
      const category = await tx.category.findUnique({ where: { id: parsed.data.id }, select: { id: true } });
      if (!category) throw new Error("Category not found.");
      const products = await tx.product.findMany({ where: { categoryId: category.id }, select: { id: true } });
      const productIds = products.map((product) => product.id);
      const historical = productIds.length ? await tx.orderItem.count({ where: { productId: { in: productIds } } }) : 0;
      if (historical) throw new Error("Cannot delete this category because its products have order history. Deactivate it instead.");
      await tx.favourite.deleteMany({ where: { productId: { in: productIds } } });
      await tx.product.deleteMany({ where: { categoryId: category.id } });
      await tx.requirementField.deleteMany({ where: { categoryId: category.id } });
      await tx.category.delete({ where: { id: category.id } });
    });
    revalidatePath("/admin/catalog"); revalidatePath("/");
    return { ok: true as const };
  } catch (error) { return { ok: false as const, error: errorMessage(error, "Couldn't delete category.") }; }
}

export async function deleteBigCategory(input: { id: string }) {
  await requireAdminSession();
  const parsed = catalogDeleteSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Invalid big category." };
  try {
    await prisma.$transaction(async (tx) => {
      const categories = await tx.category.findMany({ where: { bigCategoryId: parsed.data.id }, select: { id: true } });
      const categoryIds = categories.map((category) => category.id);
      const products = categoryIds.length ? await tx.product.findMany({ where: { categoryId: { in: categoryIds } }, select: { id: true } }) : [];
      const productIds = products.map((product) => product.id);
      const historical = productIds.length ? await tx.orderItem.count({ where: { productId: { in: productIds } } }) : 0;
      if (historical) throw new Error("Cannot delete this big category because its products have order history. Deactivate it instead.");
      await tx.favourite.deleteMany({ where: { productId: { in: productIds } } });
      await tx.product.deleteMany({ where: { categoryId: { in: categoryIds } } });
      await tx.requirementField.deleteMany({ where: { categoryId: { in: categoryIds } } });
      await tx.category.deleteMany({ where: { bigCategoryId: parsed.data.id } });
      await tx.bigCategory.delete({ where: { id: parsed.data.id } });
    });
    revalidatePath("/admin/catalog"); revalidatePath("/");
    return { ok: true as const };
  } catch (error) { return { ok: false as const, error: errorMessage(error, "Couldn't delete big category.") }; }
}

const updateBigCategorySchema = z.object({
  id: z.string().min(1),
  isActive: z.boolean().optional(),
  icon: z.string().max(8).optional(), // emoji only; "" clears
  emojiId: z.string().trim().max(64).regex(/^\d*$/).optional(), // Telegram custom emoji ID; "" clears
  sortOrder: z.number().int().optional(),
});

/** Update a big-category's isActive flag, icon (emoji only), and/or sortOrder. */
export async function updateBigCategory(
  input: z.infer<typeof updateBigCategorySchema>,
) {
  await requireAdminSession();

  const parsed = updateBigCategorySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: "Invalid big-category update." };
  }

  const { id, icon, emojiId, ...rest } = parsed.data;

  const data: Prisma.BigCategoryUpdateInput = {};
  if (rest.isActive !== undefined) data.isActive = rest.isActive;
  if (rest.sortOrder !== undefined) data.sortOrder = rest.sortOrder;
  if (icon !== undefined) data.icon = icon.trim() === "" ? null : icon.trim();
  if (emojiId !== undefined) data.emojiId = emojiId === "" ? null : emojiId;

  if (Object.keys(data).length === 0) {
    return { ok: false as const, error: "Nothing to update." };
  }

  const updated = await prisma.bigCategory.update({ where: { id }, data });
  revalidatePath("/admin");
  revalidatePath("/admin/catalog");

  return { ok: true as const, bigCategory: serializeDecimals(updated) };
}

const updateCategorySchema = z.object({
  id: z.string().min(1),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
  icon: z.string().max(8).optional(), // emoji only; "" clears
  emojiId: z.string().trim().max(64).regex(/^\d*$/).optional(), // Telegram custom emoji ID; "" clears
});

/** Update a category's isActive flag, sortOrder, and/or icon (emoji only). */
export async function updateCategory(
  input: z.infer<typeof updateCategorySchema>,
) {
  await requireAdminSession();

  const parsed = updateCategorySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: "Invalid category update." };
  }

  const { id, icon, emojiId, ...rest } = parsed.data;

  const data: Prisma.CategoryUpdateInput = {};
  if (rest.isActive !== undefined) data.isActive = rest.isActive;
  if (rest.sortOrder !== undefined) data.sortOrder = rest.sortOrder;
  if (icon !== undefined) data.icon = icon.trim() === "" ? null : icon.trim();
  if (emojiId !== undefined) data.emojiId = emojiId === "" ? null : emojiId;

  if (Object.keys(data).length === 0) {
    return { ok: false as const, error: "Nothing to update." };
  }

  const updated = await prisma.category.update({ where: { id }, data });
  revalidatePath("/admin");
  revalidatePath("/admin/catalog");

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
  manualOrders: Array<{
    id: string;
    reference: string;
    productName: string;
    status: ManualOrderStatus;
    totalAmountEtb: string;
    createdAt: string;
  }>;
  payments: Array<{
    id: string;
    amountEtb: string;
    status: PaymentStatus;
    receiptReference: string;
    createdAt: string;
    order: { reference: string } | null;
    manualOrder: { reference: string } | null;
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

  const [orders, payments, manualOrders, favourites] = await Promise.all([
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
      where: { OR: [{ order: { userId } }, { manualOrder: { userId } }] },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        amountEtb: true,
        status: true,
        receiptReference: true,
        createdAt: true,
        order: { select: { reference: true } },
        manualOrder: { select: { reference: true } },
      },
    }),
    prisma.manualOrder.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, reference: true, productName: true, status: true, totalAmountEtb: true, createdAt: true },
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
    manualOrders,
    payments,
    favourites,
  }) as unknown as AdminUserDetails;
}

// ─────────────────────────────────────────────
// Catalog — Products (Level 3, admin browser)
// ─────────────────────────────────────────────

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

// ─────────────────────────────────────────────
// Catalog tree (Big Category → Category → Product)
// ─────────────────────────────────────────────

export type AdminBigCategory = {
  id: string;
  providerId: number | null;
  name: string;
  description: string | null;
  imageUrl: string | null;
  icon: string | null;
  emojiId: string | null;
  isActive: boolean;
  sortOrder: number;
  lastSyncedAt: string | null;
  createdAt: string;
  updatedAt: string;
  _count: { categories: number };
  /** Sum of products across all child categories. */
  productCount: number;
};

export type AdminCategory = {
  id: string;
  providerId: number | null;
  bigCategoryId: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  icon: string | null;
  emojiId: string | null;
  isActive: boolean;
  sortOrder: number;
  lastSyncedAt: string | null;
  createdAt: string;
  updatedAt: string;
  _count: { products: number };
};

export interface CatalogTreeData {
  bigCategories: AdminBigCategory[];
  categories: AdminCategory[];
  products: AdminProduct[];
}

/**
 * Everything the /admin/catalog tree needs, fetched in one round-trip.
 * Products include full `AdminProduct` shape so the existing
 * `ProductEditDialog` can be reused directly from the tree.
 */
export async function getCatalogTree(): Promise<CatalogTreeData> {
  await requireAdminSession();

  const [bigCategoriesRaw, categoriesRaw, productsRaw] = await Promise.all([
    prisma.bigCategory.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { _count: { select: { categories: true } } },
    }),
    prisma.category.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { _count: { select: { products: true } } },
    }),
    prisma.product.findMany({
      orderBy: [
        { categoryId: "asc" },
        { sortOrder: "asc" },
        { createdAt: "desc" },
      ],
      include: {
        category: { include: { bigCategory: true } },
        _count: {
          select: {
            orderItems: true,
            favourites: true,
            },
        },
      },
    }),
  ]);

  // Aggregate product counts per big-category
  const productCountByBC = new Map<string, number>();
  for (const cat of categoriesRaw) {
    productCountByBC.set(
      cat.bigCategoryId,
      (productCountByBC.get(cat.bigCategoryId) ?? 0) + cat._count.products,
    );
  }

  const bigCategories = (
    serializeDecimals(bigCategoriesRaw) as unknown as Array<
      Omit<AdminBigCategory, "productCount">
    >
  ).map((bc) => ({
    ...bc,
    productCount: productCountByBC.get(bc.id) ?? 0,
  }));

  return {
    bigCategories,
    categories: serializeDecimals(
      categoriesRaw,
    ) as unknown as AdminCategory[],
    products: serializeDecimals(productsRaw) as unknown as AdminProduct[],
  };
}

// ─────────────────────────────────────────────
// Admin actions — dashboard quick buttons
// ─────────────────────────────────────────────

/**
 * Deletes ordinary and manual orders still in AWAITING_PAYMENT status. Their
 * items and linked payments cascade through the schema's onDelete rules.
 *
 * Use this to clear abandoned checkouts that were never paid.
 */
export async function deleteAllAwaitingPaymentOrders(): Promise<
  | { ok: true; deleted: number }
  | { ok: false; error: string }
> {
  await requireAdminSession();

  try {
    const [ordinary, manual] = await prisma.$transaction([
      prisma.order.deleteMany({ where: { status: "AWAITING_PAYMENT" } }),
      prisma.manualOrder.deleteMany({ where: { status: "AWAITING_PAYMENT" } }),
    ]);

    revalidatePath("/admin");
    revalidatePath("/admin/orders");
    revalidatePath("/admin/payments");
    revalidatePath("/admin/users");

    return { ok: true, deleted: ordinary.count + manual.count };
  } catch (err) {
    return {
      ok: false,
      error: errorMessage(err, "Couldn't delete awaiting orders."),
    };
  }
}

/**
 * Syncs provider pricing for every product that has a `providerItemId`.
 *
 * Primary source: GET /catalog/subcategory/:itemId/price. The live API
 * does NOT always nest the payload under `price` — it has been observed
 * returning the price fields at the envelope root and under `data`
 * (the same quirk already handled for /player/validate and for the
 * catalog list endpoints via extractObject/extractArray). So the
 * response is normalized across all three shapes before use.
 *
 * Fallback: if the price endpoint fails or returns no usable price for
 * an item, the subcategory list endpoints (`/catalog/subcategories`,
 * which carry `price` + `in_stock` per item) are fetched once and used
 * for those items. This keeps a single misbehaving endpoint — or a
 * locked-prices account — from failing the entire sync.
 *
 * Refreshes per product:
 *   • providerPriceUsd     ← unit_price (Decimal(10,6))
 *   • priceUpdatedAt       ← now
 *   • inStock              ← in_stock
 *   • providerResponse     ← raw price payload
 *   • lastSyncedAt         ← now
 *
 * Runs in batches of 5 to balance speed against the reseller API's rate
 * limits (the shop2topup client already retries 429s via Retry-After).
 * Failures are collected with their reasons and returned (and logged)
 * so a partial failure is diagnosable from the dashboard toast/server
 * logs instead of a bare "166 failed".
 */
export async function syncProductPrices(): Promise<
  | { ok: true; updated: number; failed: number; total: number; errors?: string[] }
  | { ok: false; error: string }
> {
  await requireAdminSession();

  let products: Array<{ id: string; name: string; providerItemId: number }>;
  try {
    products = await prisma.product.findMany({
      where: { providerItemId: { not: null } },
      select: { id: true, name: true, providerItemId: true },
    }) as Array<{ id: string; name: string; providerItemId: number }>;
  } catch (err) {
    return {
      ok: false,
      error: errorMessage(err, "Couldn't load products."),
    };
  }

  const total = products.length;
  if (total === 0) {
    return { ok: true, updated: 0, failed: 0, total: 0 };
  }

  let updated = 0;
  let failed = 0;
  const errors: string[] = [];
  const noteFailure = (product: { name: string; providerItemId: number }, reason: string) => {
    failed++;
    if (errors.length < 5) errors.push(`${product.name} (#${product.providerItemId}): ${reason}`);
    console.error(`[sync-prices] ${product.name} (#${product.providerItemId}) failed: ${reason}`);
  };
  const now = new Date();

  type NormalizedPrice = {
    unitPrice: string;
    originalPrice: string | null;
    discountApplied: boolean;
    inStock: boolean;
    raw: Record<string, unknown>;
  };

  /** Accept `res.price`, `res.data.price`, `res.data` (flat), or the envelope root itself. */
  function normalizePriceResponse(res: unknown): NormalizedPrice | null {
    const raw = (res ?? {}) as Record<string, unknown>;
    const candidates: Record<string, unknown>[] = [];
    const add = (v: unknown) => {
      if (v && typeof v === "object" && !Array.isArray(v)) candidates.push(v as Record<string, unknown>);
    };
    add(raw.price);
    const data = raw.data as Record<string, unknown> | undefined;
    if (data && typeof data === "object") {
      add(data.price);
      add(data);
    }
    add(raw);
    for (const c of candidates) {
      const unit = c.unit_price ?? c.price;
      if (unit != null && unit !== "") {
        return {
          unitPrice: String(unit),
          originalPrice:
            c.original_price != null && c.original_price !== "" ? String(c.original_price) : null,
          discountApplied: Boolean(c.discount_applied),
          inStock: c.in_stock == null ? true : Boolean(c.in_stock),
          raw: c,
        };
      }
    }
    return null;
  }

  // Fallback source, fetched lazily at most once: subcategory list prices.
  let fallbackByItemId: Map<number, SubCategory> | null = null;
  async function loadFallback(): Promise<Map<number, SubCategory>> {
    if (fallbackByItemId) return fallbackByItemId;
    const map = new Map<number, SubCategory>();
    try {
      const cats = extractArray<Category>(await getCategories(), "categories");
      const categoryIds = cats.map((c) => c.id).filter((id) => Number.isFinite(id));
      const lists = await Promise.all(
        categoryIds.map(async (categoryId) => {
          try {
            return extractArray<SubCategory>(await getSubCategories(categoryId), "subcategories");
          } catch {
            return [] as SubCategory[];
          }
        }),
      );
      // Also try the unfiltered list in case category listing is unavailable.
      if (lists.every((l) => l.length === 0)) {
        try {
          lists.push(extractArray<SubCategory>(await getSubCategories(), "subcategories"));
        } catch {
          /* keep empty */
        }
      }
      for (const list of lists) {
        for (const sub of list) {
          const id = Number((sub as unknown as { item_id?: number }).item_id);
          if (Number.isFinite(id)) map.set(id, sub);
        }
      }
    } catch (err) {
      console.error("[sync-prices] fallback subcategory load failed", err);
    }
    fallbackByItemId = map;
    return map;
  }

  const BATCH_SIZE = 5;
  for (let i = 0; i < products.length; i += BATCH_SIZE) {
    const batch = products.slice(i, i + BATCH_SIZE);

    await Promise.all(
      batch.map(async (product) => {
        let price: NormalizedPrice | null = null;
        let lastError = "";
        try {
          const response = await getSubCategoryPrice(product.providerItemId);
          price = normalizePriceResponse(response);
          if (!price) lastError = "price endpoint returned no unit_price";
        } catch (err) {
          lastError = errorMessage(err, "price request failed");
        }

        // Fallback: subcategory list carries price + in_stock per item.
        if (!price) {
          const fallback = await loadFallback();
          const sub = fallback.get(product.providerItemId);
          if (sub && sub.price != null && sub.price !== "") {
            price = {
              unitPrice: String(sub.price),
              originalPrice: null,
              discountApplied: false,
              inStock: sub.in_stock == null ? true : Boolean(sub.in_stock),
              raw: sub as unknown as Record<string, unknown>,
            };
          } else {
            noteFailure(product, lastError || "no price from provider or subcategory list");
            return;
          }
        }

        try {
          // Prisma Decimal columns accept string / number / Decimal — pass
          // the raw provider string to preserve exact precision.
          await prisma.product.update({
            where: { id: product.id },
            data: {
              providerPriceUsd: price.unitPrice,
              priceUpdatedAt: now,
              inStock: price.inStock,
              providerResponse: price.raw as unknown as object,
              lastSyncedAt: now,
            },
          });

          updated++;
        } catch (err) {
          noteFailure(product, errorMessage(err, "database update failed"));
        }
      }),
    );
  }

  revalidatePath("/admin");
  revalidatePath("/admin/products");
  revalidatePath("/admin/catalog");
  revalidatePath("/");

  return { ok: true, updated, failed, total, ...(errors.length ? { errors } : {}) };
}

// ─────────────────────────────────────────────
// Admin — broadcast announcement
// ─────────────────────────────────────────────

const broadcastSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title must be at least 1 character.")
    .max(50, "Title must be at most 30 characters.")
    .optional(),
  message: z
    .string()
    .trim()
    .min(10, "Message must be at least 10 characters.")
    .max(5000, "Message is too long."),
  excludeUserIds: z.array(z.string().min(1)).optional(),
});

export type BroadcastResult =
  | { ok: true; sent: number; failed: number; total: number }
  | { ok: false; error: string };

/**
 * Sends a Telegram message to every user in the DB (optionally excluding
 * specific user IDs) via the bot. Nothing is stored — this is a one-shot
 * broadcast.
 *
 * Rate-limit strategy:
 *   Telegram throttles at ~30 messages/sec per bot. We push one message
 *   every 40 ms (≈25/sec) and insert a 1-second breather every 25 sends
 *   to stay comfortably inside the limit.
 *
 * Note: very large user bases (>500) may exceed the default serverless
 * request timeout (10 s on Vercel Free). Split broadcasts by using the
 * "Exclude users" field to send to cohorts in successive runs.
 */
export async function broadcastAnnouncement(
  input: z.infer<typeof broadcastSchema>,
): Promise<BroadcastResult> {
  await requireAdminSession();

  const parsed = broadcastSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid input.",
    };
  }

  if (!bot) {
    return {
      ok: false,
      error: "Bot is not initialised on this server. Check BOT_TOKEN.",
    };
  }

  const { title, message, excludeUserIds } = parsed.data;
  if (countTelegramCharacters(message) > 1000) {
    return { ok: false, error: "Message must be at most 1000 characters (premium emoji tags count as their fallback glyph)." };
  }

  // Load every user that isn't excluded. `excludeUserIds` holds Prisma
  // User.id values (not Telegram IDs), matching the schema's primary key.
  const where =
    excludeUserIds && excludeUserIds.length > 0
      ? { id: { notIn: excludeUserIds } }
      : {};

  const users = await prisma.user.findMany({
    where,
    select: { id: true, telegramId: true },
  });

  const total = users.length;
  if (total === 0) {
    return { ok: true, sent: 0, failed: 0, total: 0 };
  }

  // Bold title on its own line, then the message body. HTML escape the
  // user-typed pieces so a stray `<` doesn't break Telegram's parser.
  const safeMessage = sanitizeTelegramHtml(message);
  const payload = title
    ? `<b>${escapeHtml(title)}</b>\n\n${safeMessage}`
    : safeMessage;

  const PER_MESSAGE_DELAY_MS = 40; // ≈25 msgs/sec
  const BATCH_SIZE = 25;
  const BATCH_PAUSE_MS = 1_000;

  let sent = 0;
  let failed = 0;

  for (let i = 0; i < users.length; i++) {
    const user = users[i];

    try {
      await bot.api.sendMessage(user.telegramId, payload, {
        parse_mode: "HTML",
        //disable_web_page_preview: true,
      });
      sent++;
    } catch (err) {
      // Common: "403 bot was blocked", "400 chat not found", "429 too many"
      failed++;
      console.warn(
        `[broadcast] failed to send to user ${user.id} (${user.telegramId})`,
        err instanceof Error ? err.message : err,
      );
    }

    const isLast = i === users.length - 1;
    if (isLast) break;

    if ((i + 1) % BATCH_SIZE === 0) {
      await new Promise((r) => setTimeout(r, BATCH_PAUSE_MS));
    } else {
      await new Promise((r) => setTimeout(r, PER_MESSAGE_DELAY_MS));
    }
  }

  return { ok: true, sent, failed, total };
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// ─────────────────────────────────────────────
// Delete operations
// ─────────────────────────────────────────────

export async function deleteUser(userId: string): Promise<
  { ok: true } | { ok: false; error: string }
> {
  await requireAdminSession();
  try {
    // User.orders has no onDelete (default Restrict). A user with orders
    // cannot be deleted until those orders are gone.
    await prisma.user.delete({ where: { id: userId } });
    revalidatePath("/admin/users");
    return { ok: true };
  } catch (err) {
    if ((err as { code?: string }).code === "P2003") {
      return {
        ok: false,
        error: "This user still has orders. Delete or reassign their orders first.",
      };
    }
    return { ok: false, error: errorMessage(err, "Couldn't delete user.") };
  }
}

export async function deleteOrder(orderId: string): Promise<
  { ok: true } | { ok: false; error: string }
> {
  await requireAdminSession();
  try {
    // OrderItem + Payment cascade (schema onDelete: Cascade).
    await prisma.order.delete({ where: { id: orderId } });
    revalidatePath("/admin/orders");
    revalidatePath("/admin/payments");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorMessage(err, "Couldn't delete order.") };
  }
}

export async function deletePayment(paymentId: string): Promise<
  { ok: true } | { ok: false; error: string }
> {
  await requireAdminSession();
  try {
    await prisma.payment.delete({ where: { id: paymentId } });
    revalidatePath("/admin/payments");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorMessage(err, "Couldn't delete payment.") };
  }
}

// ─────────────────────────────────────────────
// Shop2Topup live data
// ─────────────────────────────────────────────
//
// shop2topup has been observed returning payloads in two shapes:
//   flat:   { success: true, big_categories: [...] }
//   nested: { success: true, data: { big_categories: [...] } }
// (see the `player` / `data` normalization in src/lib/shop2topup.ts for the
// same pattern on /player/validate).
//
// Every helper below:
//   1. Catches requireAdmin() failures and returns { ok: false } instead of
//      throwing — a throw from a client-called server action unmounts the
//      React tree and shows Telegram's "page couldn't load".
//   2. Normalizes across both shapes via extractArray / extractObject.
//   3. Validates that the extracted value really has the expected shape;
//      lists fall back to [] so the client never sees `undefined`, and
//      objects (account) throw a real error so we see it in logs.
//   4. Uses withTimeout() so a slow provider resolves with { ok: false }
//      rather than hanging the caller.

async function guardedRequireAdmin(): Promise<
  { ok: true } | { ok: false; error: string }
> {
  try {
    await requireAdminSession();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Not authorized.",
    };
  }
}

/** Pull an array out of either `res[key]` or `res.data[key]`. */
function extractArray<T>(res: unknown, key: string): T[] {
  const raw = res as Record<string, unknown> | null | undefined;
  if (!raw) return [];

  const direct = raw[key];
  if (Array.isArray(direct)) return direct as T[];

  const data = raw.data;
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object") {
    const nested = (data as Record<string, unknown>)[key];
    if (Array.isArray(nested)) return nested as T[];
  }

  return [];
}

/** Pull an object out of either `res[key]` or `res.data[key]`. */
function extractObject<T>(res: unknown, key: string): T | undefined {
  const raw = res as Record<string, unknown> | null | undefined;
  if (!raw) return undefined;

  const direct = raw[key];
  if (direct && typeof direct === "object") return direct as T;

  const data = raw.data as Record<string, unknown> | undefined;
  if (data) {
    const nested = data[key];
    if (nested && typeof nested === "object") return nested as T;
  }

  return undefined;
}

export async function getShop2TopupAccount(): Promise<
  ProviderResult<AccountInfo>
> {
  const auth = await guardedRequireAdmin();
  if (!auth.ok) return auth;

  // Whenever the wallet is read here, also check the $5/$3/$1.50
  // low-balance thresholds and alert every admin once per crossing.
  void checkLowBalanceAndAlertAdmins().catch(() => undefined);

  return withTimeout(
    (async () => {
      const res = await getAccount();
      const account = extractObject<AccountInfo>(res, "account");
      if (!account) {
        console.error("[shop2topup] /account unexpected payload", res);
        throw new Error("Provider returned an unexpected account payload.");
      }
      return account;
    })(),
    6_000,
    "shop2topup /account",
  );
}

export async function getShop2TopupBigCategories(): Promise<
  ProviderResult<BigCategory[]>
> {
  const auth = await guardedRequireAdmin();
  if (!auth.ok) return auth;

  return withTimeout(
    (async () => {
      const res = await getBigCategories(true);
      return extractArray<BigCategory>(res, "big_categories");
    })(),
    6_000,
    "shop2topup big-categories",
  );
}

export async function getShop2TopupCategories(
  bigCategoryId?: number,
): Promise<ProviderResult<Category[]>> {
  const auth = await guardedRequireAdmin();
  if (!auth.ok) return auth;

  return withTimeout(
    (async () => {
      const res = await getCategories({ bigCategoryId, forUI: true });
      return extractArray<Category>(res, "categories");
    })(),
    6_000,
    "shop2topup categories",
  );
}

/**
 * Subcategories are fetched only for one category at a time.
 * Calling this without a categoryId asks shop2topup for EVERY subcategory
 * in the whole catalog — huge payload, easily exceeds the Server Action
 * response size limit and rejects with a cryptic error. Require the id.
 */
export async function getShop2TopupSubCategories(
  categoryId: number,
): Promise<ProviderResult<SubCategory[]>> {
  const auth = await guardedRequireAdmin();
  if (!auth.ok) return auth;

  return withTimeout(
    (async () => {
      const res = await getSubCategories(categoryId);
      return extractArray<SubCategory>(res, "subcategories");
    })(),
    6_000,
    "shop2topup subcategories",
  );
}

export async function getShop2TopupOrders(params?: {
  page?: number;
  limit?: number;
  status?: string;
}): Promise<ProviderResult<{ orders: OrderItem[] }>> {
  const auth = await guardedRequireAdmin();
  if (!auth.ok) return auth;

  return withTimeout(
    (async () => {
      const res = await listOrders(params);
      return { orders: extractArray<OrderItem>(res, "orders") };
    })(),
    8_000,
    "shop2topup orders",
  );
}


/** Admin-only manual status correction for an order. */
export async function updateAdminOrderStatus(input: { orderId: string; status: OrderStatus }) {
  await requireAdminSession();
  const parsed = z.object({
    orderId: z.string().min(1),
    status: z.enum([
      "AWAITING_PAYMENT", "PAID", "PROCESSING", "MANUAL_REVIEW", "COMPLETED",
      "FAILED", "CANCELLED", "REFUNDED", "PARTIALLY_REFUNDED",
    ]),
  }).safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Invalid order status." };
  try {
    const before = await prisma.order.findUnique({ where: { id: parsed.data.orderId }, select: { id: true, status: true } });
    if (!before) return { ok: false as const, error: "Order not found." };
    await prisma.$transaction(async (tx) => {
      const order = await tx.order.update({ where: { id: parsed.data.orderId }, data: { status: parsed.data.status }, select: { id: true } });
      if (parsed.data.status === "REFUNDED") {
        const payment = await tx.payment.findUnique({ where: { orderId: order.id }, select: { id: true, receiptReference: true } });
        if (payment) await tx.payment.update({ where: { id: payment.id }, data: { receiptReference: refundedReceiptIdentifier(payment.id, payment.receiptReference), providerRaw: Prisma.DbNull } });
      }
    });
    await notifyOrderStatusChange(parsed.data.orderId, parsed.data.status, before.status);
    revalidatePath("/admin/orders");
    revalidatePath("/admin/payments");
    revalidatePath("/admin");
    revalidatePath("/orders");
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: errorMessage(error, "Couldn't update order status.") };
  }
}

/** Admin-only manual status correction for a payment. */
export async function updateAdminPaymentStatus(input: { paymentId: string; status: PaymentStatus }) {
  await requireAdminSession();
  const parsed = z.object({
    paymentId: z.string().min(1),
    status: z.enum(["PENDING", "VERIFYING", "VERIFIED", "MANUAL_REVIEW", "FAILED"]),
  }).safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Invalid payment status." };
  try {
    await prisma.payment.update({ where: { id: parsed.data.paymentId }, data: { status: parsed.data.status } });
    revalidatePath("/admin/payments");
    revalidatePath("/admin/orders");
    revalidatePath("/admin");
    revalidatePath("/payments");
    revalidatePath("/orders");
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: errorMessage(error, "Couldn't update payment status.") };
  }
}

// ─────────────────────────────────────────────
// Manual products & orders (admin)
// ─────────────────────────────────────────────

const manualProductSchema = z.object({
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(1000).optional(),
  imageUrl: z.string().trim().max(500).optional(),
  priceEtb: z.number().positive().max(10_000_000),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(9999).default(0),
  icon: z.string().trim().max(32).optional(),
  emojiId: z.string().trim().max(64).optional(),
  requiresEmail: z.boolean().default(false),
  requiresUsername: z.boolean().default(true),
  requiresPassword: z.boolean().default(true),
  isCategory: z.boolean().default(false),
  parentId: z.string().min(1).nullable().optional(),
});

export async function getAdminManualProducts() {
  await requireAdminSession();
  const data = await prisma.manualProduct.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      parent: { select: { id: true, name: true } },
      _count: { select: { children: true, orders: true } },
    },
  });
  return serializeDecimals(data);
}

export async function createManualProduct(input: z.infer<typeof manualProductSchema>) {
  await requireAdminSession();
  const parsed = manualProductSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  const d = parsed.data;
  if (d.parentId && d.parentId === "self") return { ok: false as const, error: "Invalid parent." };
  try {
    const created = await prisma.manualProduct.create({
      data: {
        name: d.name,
        description: d.description?.trim() || null,
        imageUrl: d.imageUrl?.trim() || null,
        priceEtb: d.priceEtb,
        isActive: d.isActive,
        sortOrder: d.sortOrder,
        icon: d.icon?.trim() || null,
        emojiId: d.emojiId?.trim() || null,
        requiresEmail: d.requiresEmail,
        requiresUsername: d.requiresUsername,
        requiresPassword: d.requiresPassword,
        isCategory: d.isCategory,
        parentId: d.parentId || null,
      },
    });
    revalidatePath("/admin/manual-products");
    revalidatePath("/");
    return { ok: true as const, id: created.id };
  } catch (error) {
    return { ok: false as const, error: errorMessage(error, "Couldn't create manual product.") };
  }
}

export async function updateManualProduct(input: { id: string } & z.infer<typeof manualProductSchema>) {
  await requireAdminSession();
  const parsed = z.object({ id: z.string().min(1) }).extend(manualProductSchema.shape).safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  const d = parsed.data;
  if (d.parentId === d.id) return { ok: false as const, error: "A product cannot be its own parent." };
  try {
    await prisma.manualProduct.update({
      where: { id: d.id },
      data: {
        name: d.name,
        description: d.description?.trim() || null,
        imageUrl: d.imageUrl?.trim() || null,
        priceEtb: d.priceEtb,
        isActive: d.isActive,
        sortOrder: d.sortOrder,
        icon: d.icon?.trim() || null,
        emojiId: d.emojiId?.trim() || null,
        requiresEmail: d.requiresEmail,
        requiresUsername: d.requiresUsername,
        requiresPassword: d.requiresPassword,
        isCategory: d.isCategory,
        parentId: d.parentId || null,
      },
    });
    revalidatePath("/admin/manual-products");
    revalidatePath("/");
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: errorMessage(error, "Couldn't update manual product.") };
  }
}

export async function deleteManualProduct(id: string) {
  await requireAdminSession();
  const parsed = catalogDeleteSchema.safeParse({ id });
  if (!parsed.success) return { ok: false as const, error: "Invalid id." };
  try {
    const orders = await prisma.manualOrder.count({ where: { manualProductId: parsed.data.id } });
    if (orders > 0) return { ok: false as const, error: "This product has orders. Deactivate it instead." };
    await prisma.manualProduct.delete({ where: { id: parsed.data.id } });
    revalidatePath("/admin/manual-products");
    revalidatePath("/");
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: errorMessage(error, "Couldn't delete manual product.") };
  }
}

export type ManualOrdersFilter = "all" | "needs_fulfilment" | ManualOrderStatus;

export async function getAdminManualOrders(params: {
  filter?: ManualOrdersFilter;
  search?: string;
  limit?: number;
  offset?: number;
} = {}) {
  await requireAdminSession();
  // Validate the filter before it reaches Prisma: an unknown value used as
  // a status enum throws a Prisma validation error (surfaced in production
  // as React error #441). Accept the legacy "needs_action" alias too.
  const rawFilter = (params.filter as string | undefined) ?? "all";
  const MANUAL_STATUSES: ManualOrderStatus[] = [
    "AWAITING_PAYMENT", "PAID", "PROCESSING", "COMPLETED", "FAILED", "REFUNDED",
  ];
  const filter: ManualOrdersFilter =
    rawFilter === "needs_action" || rawFilter === "needs_fulfilment"
      ? "needs_fulfilment"
      : (MANUAL_STATUSES as string[]).includes(rawFilter)
        ? (rawFilter as ManualOrderStatus)
        : "all";
  const limit = Math.min(100, Math.max(1, Math.trunc(params.limit ?? 50)));
  const offset = Math.max(0, Math.trunc(params.offset ?? 0));
  const where: Prisma.ManualOrderWhereInput = {};
  if (filter === "needs_fulfilment") where.status = { in: ["PAID", "PROCESSING"] };
  else if (filter !== "all") where.status = filter;
  const search = params.search?.trim();
  if (search) {
    where.OR = [
      { reference: { contains: search, mode: "insensitive" } },
      { productName: { contains: search, mode: "insensitive" } },
      { user: { name: { contains: search, mode: "insensitive" } } },
      { user: { username: { contains: search, mode: "insensitive" } } },
      { user: { telegramId: { contains: search, mode: "insensitive" } } },
      { email: { contains: search, mode: "insensitive" } },
      { username: { contains: search, mode: "insensitive" } },
    ];
  }
  const [orders, total] = await Promise.all([
    prisma.manualOrder.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
      include: {
        user: { select: { id: true, avatar: true, name: true, username: true, telegramId: true } },
        manualProduct: { select: { id: true, name: true, imageUrl: true, icon: true } },
        payment: true,
      },
    }),
    prisma.manualOrder.count({ where }),
  ]);
  return { orders: serializeDecimals(orders), total };
}

export async function getManualOrderCounts() {
  await requireAdminSession();
  const rows = await prisma.manualOrder.groupBy({ by: ["status"], _count: { _all: true } });
  const counts: Record<ManualOrderStatus, number> = {
    AWAITING_PAYMENT: 0, PAID: 0, PROCESSING: 0, COMPLETED: 0, FAILED: 0, REFUNDED: 0,
  };
  for (const row of rows) counts[row.status] = row._count._all;
  return counts;
}

const MANUAL_TRANSITIONS: Record<ManualOrderStatus, ManualOrderStatus[]> = {
  AWAITING_PAYMENT: ["PAID", "FAILED"],
  PAID: ["PROCESSING", "COMPLETED", "FAILED", "REFUNDED"],
  PROCESSING: ["COMPLETED", "FAILED", "REFUNDED", "PAID"],
  COMPLETED: [],
  FAILED: ["PAID"],
  REFUNDED: [],
};

export async function updateManualOrderStatus(input: {
  manualOrderId: string;
  status: ManualOrderStatus;
  adminNote?: string;
}) {
  await requireAdminSession();
  const parsed = z.object({
    manualOrderId: z.string().min(1),
    status: z.enum(["AWAITING_PAYMENT", "PAID", "PROCESSING", "COMPLETED", "FAILED", "REFUNDED"]),
    adminNote: z.string().trim().max(1000).optional(),
  }).safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Invalid manual order status." };
  try {
    const before = await prisma.manualOrder.findUnique({
      where: { id: parsed.data.manualOrderId },
      select: { id: true, status: true },
    });
    if (!before) return { ok: false as const, error: "Manual order not found." };
    if (before.status !== parsed.data.status && !MANUAL_TRANSITIONS[before.status].includes(parsed.data.status)) {
      return { ok: false as const, error: `Cannot move a ${before.status} order to ${parsed.data.status}.` };
    }
    await prisma.manualOrder.update({
      where: { id: before.id },
      data: {
        status: parsed.data.status,
        adminNote: parsed.data.adminNote?.trim() || undefined,
      },
    });
    await notifyManualOrderStatusChange(before.id, parsed.data.status, before.status);
    revalidatePath("/admin/manual-orders");
    revalidatePath("/admin");
    revalidatePath("/orders");
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: errorMessage(error, "Couldn't update manual order.") };
  }
}

// ─────────────────────────────────────────────
// Diagnostics page data (voucher codes)
// ─────────────────────────────────────────────

export async function getVoucherCodes(params: { search?: string; limit?: number; offset?: number } = {}) {
  await requireAdminSession();
  const limit = Math.min(100, Math.max(1, Math.trunc(params.limit ?? 50)));
  const offset = Math.max(0, Math.trunc(params.offset ?? 0));
  const search = params.search?.trim();
  const where: Prisma.VoucherCodeWhereInput = search
    ? { OR: [
        { code: { contains: search, mode: "insensitive" } },
        { serialNumber: { contains: search, mode: "insensitive" } },
        { orderItem: { productName: { contains: search, mode: "insensitive" } } },
        { orderItem: { order: { reference: { contains: search, mode: "insensitive" } } } },
      ] }
    : {};
  const [rows, total] = await Promise.all([
    prisma.voucherCode.findMany({
      where, orderBy: { createdAt: "desc" }, take: limit, skip: offset,
      include: { orderItem: { select: { id: true, productName: true, order: { select: { reference: true, userId: true } } } } },
    }),
    prisma.voucherCode.count({ where }),
  ]);
  return { rows: serializeDecimals(rows), total };
}
