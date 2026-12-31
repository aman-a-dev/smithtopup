"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "motion/react";
import {
  IconUsers,
  IconShoppingCart,
  IconCoins,
  IconAlertTriangle,
  IconBox,
  IconWallet,
  IconPlugConnected,
  IconRefresh,
  IconTrash,
  IconSend,
  IconBuildingBank,
  IconTrendingUp,
  IconHandClick,
} from "@tabler/icons-react";
import { Bar, BarChart, CartesianGrid, XAxis } from "recharts";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
} from "@/components/ui/empty";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { ConfirmDialog } from "@/components/blocks/confirm-dialog";
import { BroadcastDialog } from "@/components/admin/broadcast-dialog";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { cn, formatPrice } from "@/lib/utils";
import type { OrderStatus, PaymentStatus } from "@/generated/prisma/enums";
import {
  deleteAllAwaitingPaymentOrders,
  syncProductPrices,
  type DashboardStats,
} from "@/actions/admin";

interface AdminDashboardProps {
  stats: DashboardStats;
}

// ─────────────────────────────────────────────
// Status maps
// ─────────────────────────────────────────────

const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  AWAITING_PAYMENT: "Awaiting payment",
  PAID: "Paid",
  PROCESSING: "Processing",
  MANUAL_REVIEW: "In review",
  COMPLETED: "Completed",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
  REFUNDED: "Refunded",
  PARTIALLY_REFUNDED: "Partially refunded",
};

const ORDER_STATUS_STYLE: Record<OrderStatus, string> = {
  AWAITING_PAYMENT:
    "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  PAID: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400",
  PROCESSING:
    "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400",
  MANUAL_REVIEW:
    "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-400",
  COMPLETED:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  FAILED: "border-destructive/30 bg-destructive/10 text-destructive",
  CANCELLED: "border-border bg-muted text-muted-foreground",
  REFUNDED:
    "border-zinc-500/30 bg-zinc-500/10 text-zinc-700 dark:text-zinc-400",
  PARTIALLY_REFUNDED:
    "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-400",
};

const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  PENDING: "Pending",
  VERIFYING: "Verifying",
  VERIFIED: "Verified",
  MANUAL_REVIEW: "In review",
  FAILED: "Failed",
};

const PAYMENT_STATUS_STYLE: Record<PaymentStatus, string> = {
  PENDING: "text-muted-foreground",
  VERIFYING: "text-blue-600 dark:text-blue-400",
  VERIFIED: "text-emerald-600 dark:text-emerald-400",
  MANUAL_REVIEW: "text-orange-600 dark:text-orange-400",
  FAILED: "text-destructive",
};

function fadeUp(index: number) {
  return {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.25, ease: "easeOut" as const, delay: index * 0.04 },
  };
}

const chartConfig = {
  count: { label: "Orders", color: "var(--chart-1)" },
} satisfies ChartConfig;

const profitChartConfig = {
  sales: { label: "Sales (ETB)", color: "var(--chart-2)" },
  actualCost: { label: "True cost @196 (ETB)", color: "var(--chart-1)" },
  shopCost: { label: "Cost @ shop rate (ETB)", color: "var(--chart-3)" },
} satisfies ChartConfig;

function CustomerIdentity({ user }: { user: { avatar: string | null; name: string | null; username: string | null; telegramId?: string } }) {
  const title = user.name ?? (user.username ? `@${user.username}` : user.telegramId ?? "Customer");
  const avatarUrl = user.avatar?.match(/^https?:\/\//) ? user.avatar : null;
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Avatar className="size-8 shrink-0">
        {avatarUrl ? <AvatarImage src={avatarUrl} alt={title} referrerPolicy="no-referrer" /> : null}
        <AvatarFallback>{title.slice(0, 2).toUpperCase()}</AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <span className="block max-w-32 truncate font-medium">{user.name ?? "Unnamed user"}</span>
        <span className="block max-w-32 truncate text-xs text-muted-foreground">{user.username ? `@${user.username}` : user.telegramId ? `TG ${user.telegramId}` : "No username"}</span>
      </div>
    </div>
  );
}

function componentStatus(data: Record<string, unknown>, names: string[]) {
  const components = Array.isArray(data.components) ? data.components : [];
  const found = components.find((component) => {
    if (!component || typeof component !== "object") return false;
    const name = String((component as Record<string, unknown>).name ?? "").toLowerCase();
    return names.some((candidate) => name.includes(candidate));
  }) as Record<string, unknown> | undefined;
  return {
    status: String(found?.status ?? "unknown"),
    responseMs: typeof found?.responseMs === "number" ? found.responseMs : null,
  };
}

const WALLET_COMPONENTS = [
  { key: "telebirr", label: "Telebirr", image: "/telebirr.png", match: ["telebirr"] },
  { key: "kaafi", label: "Kaafi", image: "/kaafi.png", match: ["kaafi"] },
  { key: "coopay", label: "COOPay", image: "/coopay.png", match: ["cbe birr", "coopay"] },
] as const;

function statusLabel(status: string) {
  return status === "operational" ? "Operational" : status === "slow" ? "Slow" : status === "down" ? "Down" : "Unknown";
}

export function AdminDashboard({ stats }: AdminDashboardProps) {
  const router = useRouter();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [deleting, startDelete] = useTransition();
  const [syncing, startSync] = useTransition();

  const busy = deleting || syncing;

  function handleSync() {
    if (busy) return;
    startSync(async () => {
      const loadingId = toast.add({
        type: "loading",
        title: "Syncing provider prices…",
        description: "This can take a few seconds.",
        timeout: 0,
      });
      try {
        const result = await syncProductPrices();
        if (!result.ok) {
          toast.add({
            type: "error",
            title: "Sync failed",
            description: result.error,
          });
          return;
        }
        const description =
          result.total === 0
            ? "No products with a provider ID to sync."
            : `Updated ${result.updated} of ${result.total}` +
            (result.failed > 0 ? ` · ${result.failed} failed` : "") +
            (result.errors?.length ? `\n${result.errors[0]}` : "");
        toast.add({
          type: result.failed > 0 && result.updated === 0 ? "error" : "success",
          title: "Prices synced",
          description,
        });
        router.refresh();
      } catch {
        toast.add({
          type: "error",
          title: "Something went wrong",
          description: "Please try again.",
        });
      } finally {
        toast.close(loadingId);
      }
    });
  }

  function handleDelete() {
    if (busy) return;
    startDelete(async () => {
      const loadingId = toast.add({
        type: "loading",
        title: "Deleting awaiting orders…",
        timeout: 0,
      });
      try {
        const result = await deleteAllAwaitingPaymentOrders();
        if (!result.ok) {
          toast.add({
            type: "error",
            title: "Delete failed",
            description: result.error,
          });
          return;
        }
        toast.add({
          type: "success",
          title: "Deleted",
          description:
            result.deleted === 0
              ? "No awaiting ordinary or manual orders to delete."
              : `${result.deleted} awaiting ordinary or manual order(s) removed.`,
        });
        setConfirmDelete(false);
        router.refresh();
      } catch {
        toast.add({
          type: "error",
          title: "Something went wrong",
          description: "Please try again.",
        });
      } finally {
        toast.close(loadingId);
      }
    });
  }

  const kpis = [
    {
      label: "Users",
      value: stats.counts.totalUsers.toLocaleString(),
      icon: IconUsers,
    },
    {
      label: "Orders",
      value: stats.counts.totalOrders.toLocaleString(),
      icon: IconShoppingCart,
    },
    {
      label: "Verified revenue",
      value: formatPrice(stats.revenueEtb),
      icon: IconCoins,
    },
    {
      label: "Active products",
      value: `${stats.counts.activeProducts}/${stats.counts.totalProducts}`,
      icon: IconBox,
    },
    {
      label: "Payments in review",
      value: stats.counts.reviewPayments.toLocaleString(),
      icon: IconAlertTriangle,
    },
    {
      label: "Manual orders",
      value: stats.counts.totalManualOrders.toLocaleString(),
      icon: IconHandClick,
    },
    {
      label: "Manual needs action",
      value: stats.counts.pendingManualOrders.toLocaleString(),
      icon: IconHandClick,
    },
  ];

  const chartData = stats.ordersByStatus.map((row) => ({
    status: ORDER_STATUS_LABEL[row.status],
    count: row.count,
  }));
  const timeWindowData = [
    { period: "Today", count: stats.orderTimeWindows.today },
    { period: "Yesterday", count: stats.orderTimeWindows.yesterday },
    { period: "This week", count: stats.orderTimeWindows.thisWeek },
    { period: "This month", count: stats.orderTimeWindows.thisMonth },
  ];

  const profit = stats.profitMonitoring.ok ? stats.profitMonitoring.data : null;
  const profitChartData = profit
    ? [
        {
          name: "ETB",
          sales: Math.round(profit.totalSuccessfulSalesEtb),
          actualCost: Math.round(profit.totalActualProductCostsEtb),
          shopCost: Math.round(profit.totalShopRateProductCostsEtb),
        },
      ]
    : [];

  return (
    <div className="min-w-0 space-y-4">
      {/* ── Quick actions ── */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="default"
          size="sm"
          onClick={() => setBroadcastOpen(true)}
          disabled={busy}
        >
          <IconSend className="size-4" />
          Broadcast message
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleSync}
          disabled={busy}
        >
          {syncing ? (
            <Spinner className="size-4" />
          ) : (
            <IconRefresh className="size-4" />
          )}
          Sync provider prices
        </Button>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          onClick={() => setConfirmDelete(true)}
          disabled={busy}
        >
          {deleting ? (
            <Spinner className="size-4" />
          ) : (
            <IconTrash className="size-4" />
          )}
          Delete awaiting orders
        </Button>
      </div>

      {/* ── KPI row ── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
        {kpis.map((kpi, i) => (
          <motion.div key={kpi.label} {...fadeUp(i)} className="min-w-0">
            <Card size="sm" className="min-w-0">
              <CardContent className="flex items-center justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <p className="truncate text-xs text-muted-foreground">
                    {kpi.label}
                  </p>
                  <p className="text-lg font-semibold tabular-nums">
                    {kpi.value}
                  </p>
                </div>
                <kpi.icon className="size-5 shrink-0 text-muted-foreground" />
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      <motion.div {...fadeUp(kpis.length)} className="min-w-0">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Orders by time period</CardTitle>
            <CardDescription>New orders created during each window</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 pt-0">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {timeWindowData.map((entry) => (
                <div key={entry.period} className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">{entry.period}</p>
                  <p className="mt-1 text-xl font-semibold tabular-nums">{entry.count.toLocaleString()}</p>
                </div>
              ))}
            </div>
            <ChartContainer config={chartConfig} className="aspect-auto h-[160px] w-full">
              <BarChart data={timeWindowData}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="period" tickLine={false} axisLine={false} tickMargin={8} fontSize={11} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="count" fill="var(--color-count)" radius={4} />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </motion.div>

      {/* ── Provider status row ── */}
      <div className="grid gap-3 sm:grid-cols-2">
        <motion.div {...fadeUp(kpis.length)} className="min-w-0">
          <Card className="min-w-0">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-1.5 text-sm">
                <IconWallet className="size-4 text-muted-foreground" />
                shop2topup
              </CardTitle>
              <CardDescription>Reseller account</CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
              {stats.shop2topup.ok ? (
                <dl className="space-y-1.5 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted-foreground">Wallet</dt>
                    <dd className="font-medium tabular-nums">
                      {stats.shop2topup.data.wallet}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted-foreground">Account</dt>
                    <dd className="truncate font-medium">
                      {stats.shop2topup.data.email ?? stats.shop2topup.data.username ?? "—"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted-foreground">Status</dt>
                    <dd
                      className={cn(
                        "font-medium",
                        stats.shop2topup.data.enabled === false
                          ? "text-destructive"
                          : "text-emerald-600 dark:text-emerald-400",
                      )}
                    >
                      {stats.shop2topup.data.enabled === false ? "Disabled" : "Connected"}
                      {stats.shop2topup.data.verified ? " · Verified" : ""}
                    </dd>
                  </div>
                </dl>
              ) : (
                <Empty>
                  <EmptyHeader>
                    <EmptyTitle>Unavailable</EmptyTitle>
                    <EmptyDescription>{stats.shop2topup.error}</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}
            </CardContent>
          </Card>
        </motion.div>

        <motion.div {...fadeUp(kpis.length + 1)} className="min-w-0">
          <Card className="min-w-0">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-1.5 text-sm">
                <IconPlugConnected className="size-4 text-muted-foreground" />
                links.et
              </CardTitle>
              <CardDescription>Payment verification</CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
              {stats.linksEt.ok ? (
                (() => {
                  const entries = Object.entries(stats.linksEt.data).filter(
                    ([, value]) =>
                      ["string", "number", "boolean"].includes(typeof value),
                  );
                  return entries.length > 0 ? (
                    <dl className="space-y-1.5 text-sm">
                      {entries.map(([key, value]) => (
                        <div
                          key={key}
                          className="flex items-center justify-between gap-3"
                        >
                          <dt className="capitalize text-muted-foreground">
                            {key.replace(/_/g, " ")}
                          </dt>
                          <dd className="truncate font-medium tabular-nums">
                            {String(value)}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Connected — no stats reported.
                    </p>
                  );
                })()
              ) : (
                <Empty>
                  <EmptyHeader>
                    <EmptyTitle>Unavailable</EmptyTitle>
                    <EmptyDescription>{stats.linksEt.error}</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* ── Requested links.et wallet statuses ── */}
      <motion.div {...fadeUp(kpis.length + 2)} className="min-w-0">
        <Card className="min-w-0">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-1.5 text-sm">
              <IconBuildingBank className="size-4 text-muted-foreground" />
              Payment wallets
            </CardTitle>
            <CardDescription>Live provider status from links.et</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-2 pt-0 sm:grid-cols-3">
            {WALLET_COMPONENTS.map((wallet) => {
              const info = stats.linksEt.ok ? componentStatus(stats.linksEt.data, wallet.match as unknown as string[]) : null;
              const status = info?.status ?? "unavailable";
              return (
                <div key={wallet.key} className="flex items-center gap-3 rounded-lg border p-3">
                  <img src={wallet.image} alt="" className="size-9 rounded-md object-contain" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{wallet.label}</p>
                    <p className={cn("text-xs", status === "operational" ? "text-emerald-600 dark:text-emerald-400" : status === "slow" ? "text-amber-600 dark:text-amber-400" : "text-destructive")}>
                      {stats.linksEt.ok ? statusLabel(status) : "Unavailable"}
                      {info?.responseMs != null ? ` · ${info.responseMs} ms` : ""}
                    </p>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </motion.div>

      {/* ── Shop2Topup profit monitoring ── */}
      <motion.div {...fadeUp(kpis.length + 3)} className="min-w-0">
        <Card className="min-w-0">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-1.5 text-sm">
              <IconTrendingUp className="size-4 text-muted-foreground" />
              Profit — how the money works
            </CardTitle>
            <CardDescription>
              You buy USD at <b>1 USD = {profit?.actualUsdRateEtb ?? 196} ETB</b> and load it into shop2topup.
              Each completed order spends provider USD; you sell in ETB.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-0">
            <div className="rounded-lg border bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground">
              <p><b className="text-foreground">Total put in</b> = wallet still in shop2topup + USD already spent on completed orders. Converted at {profit?.actualUsdRateEtb ?? 196} ETB/USD, that&apos;s everything you paid in.</p>
              <p className="mt-1"><b className="text-foreground">True cost</b> = USD spent × {profit?.actualUsdRateEtb ?? 196}. &nbsp;<b className="text-foreground">Profit</b> = sales − true cost. Example: buy 1 USD for 196 ETB, sell the product for 200 ETB → profit = 200 − 196 = <b className="text-foreground">4 ETB</b>. At the shop valuation rate ({profit?.shop2topupUsdRateEtb ?? 200} ETB/USD) that same sale shows 0 profit.</p>
            </div>
            {profit ? (
              <>
                <div className="grid grid-cols-2 gap-2 text-sm lg:grid-cols-4">
                  {[
                    ["Sales (completed)", formatPrice(profit.totalSuccessfulSalesEtb), `${profit.completedOrderCount} orders`],
                    ["True cost @196", formatPrice(profit.totalActualProductCostsEtb), `$${profit.totalUsdSpent.toFixed(2)} spent`],
                    ["Profit (true)", formatPrice(profit.actualGrossProfitEtb), "sales − true cost"],
                    ["Profit @ shop rate", formatPrice(profit.shop2topupValuationProfitEtb), `cost at ${profit.shop2topupUsdRateEtb} ETB/USD`],
                    ["USD deposited*", `$${profit.totalUsdDeposited.toFixed(2)}`, formatPrice(profit.totalActualInvestmentEtb) + " invested"],
                    ["Wallet now", `$${profit.currentShop2topupBalanceUsd.toFixed(2)}`, formatPrice(profit.currentWalletValueEtb) + " at 196"],
                    ["Actual investment", formatPrice(profit.totalActualInvestmentEtb), "deposited × 196"],
                    ["Shop-rate cost", formatPrice(profit.totalShopRateProductCostsEtb), `spent × ${profit.shop2topupUsdRateEtb}`],
                  ].map(([label, value, hint]) => (
                    <div key={label} className="rounded-lg border p-3">
                      <p className="text-xs text-muted-foreground">{label}</p>
                      <p className="mt-1 font-semibold tabular-nums">{value}</p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>
                    </div>
                  ))}
                </div>
                <ChartContainer config={profitChartConfig} className="aspect-auto h-[180px] w-full">
                  <BarChart data={profitChartData}>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="name" tickLine={false} axisLine={false} tickMargin={8} fontSize={11} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Bar dataKey="sales" fill="var(--color-sales)" radius={4} />
                    <Bar dataKey="actualCost" fill="var(--color-actualCost)" radius={4} />
                    <Bar dataKey="shopCost" fill="var(--color-shopCost)" radius={4} />
                  </BarChart>
                </ChartContainer>
                <p className="text-[11px] text-muted-foreground">* Deposited USD = current wallet + USD spent on completed orders (no deposit ledger in the schema). Wallet deposits are not counted as product expenses.</p>
              </>
            ) : (
              <Empty><EmptyHeader><EmptyTitle>Unavailable</EmptyTitle><EmptyDescription>{stats.profitMonitoring.ok ? "Profit monitoring is unavailable right now." : stats.profitMonitoring.error}</EmptyDescription></EmptyHeader></Empty>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* ── Manual orders shortcut ── */}
      <motion.div {...fadeUp(kpis.length + 4)} className="min-w-0">
        <Card className="min-w-0">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="flex items-center gap-2 font-medium"><IconHandClick className="size-4 shrink-0 text-muted-foreground" /> Manual orders</p>
              <p className="text-sm text-muted-foreground">{stats.counts.pendingManualOrders} need action · {stats.counts.totalManualOrders} total. Customers are notified in Telegram on every status change.</p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Link href="/admin/manual-orders" className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90">Fulfil orders</Link>
              <Link href="/admin/manual-products" className="inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium hover:bg-accent">Manage products</Link>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* ── Orders by status chart ── */}
      <motion.div {...fadeUp(kpis.length + 2)} className="min-w-0">
        <Card className="min-w-0">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Orders by status</CardTitle>
            <CardDescription>All-time breakdown</CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            {chartData.length > 0 ? (
              <ChartContainer
                config={chartConfig}
                className="aspect-auto h-[200px] w-full"
              >
                <BarChart data={chartData}>
                  <CartesianGrid vertical={false} />
                  <XAxis
                    dataKey="status"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    fontSize={11}
                    interval={0}
                    angle={-20}
                    textAnchor="end"
                    height={50}
                  />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="count" fill="var(--color-count)" radius={4} />
                </BarChart>
              </ChartContainer>
            ) : (
              <Empty>
                <EmptyHeader>
                  <EmptyTitle>No orders yet</EmptyTitle>
                  <EmptyDescription>
                    Orders will appear here once customers start buying.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* ── Recent orders + payments needing review ── */}
      <div className="grid gap-3 lg:grid-cols-2">
        <motion.div {...fadeUp(kpis.length + 3)} className="min-w-0">
          <Card className="min-w-0 overflow-hidden">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Recent orders</CardTitle>
              <CardDescription>Latest across all users</CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
              {stats.recentOrders.length > 0 ? (
                <div className="-mx-2 overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="whitespace-nowrap">Order</TableHead>
                        <TableHead className="whitespace-nowrap">Customer</TableHead>
                        <TableHead className="whitespace-nowrap">Status</TableHead>
                        <TableHead className="whitespace-nowrap text-right">
                          Amount
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {stats.recentOrders.map((order) => (
                        <TableRow key={order.id}>
                          <TableCell className="whitespace-nowrap font-mono text-xs">
                            #{order.reference.slice(-8).toUpperCase()}
                          </TableCell>
                          <TableCell><CustomerIdentity user={order.user} /></TableCell>
                          <TableCell className="whitespace-nowrap">
                            <span
                              className={cn(
                                "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium",
                                ORDER_STATUS_STYLE[order.status],
                              )}
                            >
                              {ORDER_STATUS_LABEL[order.status]}
                            </span>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-right tabular-nums">
                            {formatPrice(order.totalAmountEtb)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <Empty>
                  <EmptyHeader>
                    <EmptyTitle>No orders yet</EmptyTitle>
                    <EmptyDescription>New orders will show up here.</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}
            </CardContent>
          </Card>
        </motion.div>

        <motion.div {...fadeUp(kpis.length + 4)} className="min-w-0">
          <Card className="min-w-0 overflow-hidden">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Payments needing review</CardTitle>
              <CardDescription>Pending, verifying, or flagged</CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
              {stats.recentPayments.length > 0 ? (
                <div className="-mx-2 overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="whitespace-nowrap">Order</TableHead>
                        <TableHead className="whitespace-nowrap">Customer</TableHead>
                        <TableHead className="whitespace-nowrap">Status</TableHead>
                        <TableHead className="whitespace-nowrap text-right">
                          Amount
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {stats.recentPayments.map((payment) => (
                        <TableRow key={payment.id}>
                          <TableCell className="whitespace-nowrap font-mono text-xs">
                            #{payment.order?.reference.slice(-8).toUpperCase() ?? payment.manualOrder?.reference.slice(-8).toUpperCase() ?? '—'}
                          </TableCell>
                          <TableCell>
                            {payment.order?.user || payment.manualOrder?.user
                              ? <CustomerIdentity user={payment.order?.user ?? payment.manualOrder!.user} />
                              : "—"}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <span
                              className={cn(
                                "text-xs font-medium",
                                PAYMENT_STATUS_STYLE[payment.status],
                              )}
                            >
                              {PAYMENT_STATUS_LABEL[payment.status]}
                            </span>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-right tabular-nums">
                            {formatPrice(payment.amountEtb)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <Empty>
                  <EmptyHeader>
                    <EmptyTitle>All caught up</EmptyTitle>
                    <EmptyDescription>
                      No payments are waiting for review.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* ── Dialogs ── */}
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={(next) => {
          if (!deleting) setConfirmDelete(next);
        }}
        title="Delete all awaiting orders?"
        description="This permanently removes ordinary and manual orders still in AWAITING_PAYMENT status, along with linked items and payments. Paid, processing, and completed orders are NOT affected. This cannot be undone."
        confirmLabel="Delete all"
        cancelLabel="Cancel"
        variant="destructive"
        isLoading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />

      <BroadcastDialog open={broadcastOpen} onOpenChange={setBroadcastOpen} />
    </div>
  );
}

// ─────────────────────────────────────────────
// Skeleton
// ─────────────────────────────────────────────

export function AdminDashboardSkeleton() {
  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-8 w-40" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="min-w-0 rounded-xl border p-4">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="mt-2 h-5 w-12" />
          </div>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="min-w-0 space-y-3 rounded-xl border p-4">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        ))}
      </div>
      <div className="min-w-0 space-y-3 rounded-xl border p-4">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-[200px] w-full" />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="min-w-0 space-y-2 rounded-xl border p-4">
            <Skeleton className="h-4 w-32" />
            {Array.from({ length: 3 }).map((__, j) => (
              <Skeleton key={j} className="h-6 w-full" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
