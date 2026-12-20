"use client";

import { motion } from "motion/react";
import { IconCopy, IconTicket, IconUser } from "@tabler/icons-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { PendingOrderActions } from "@/components/blocks/pending-order-actions";
import { cn, formatPrice, type Serialized } from "@/lib/utils";
import type {
  OrderItemModel,
  OrderModel,
  PaymentModel,
  ProductModel,
  VoucherCodeModel,
} from "@/generated/prisma/models";
import type { OrderStatus, PaymentStatus } from "@/generated/prisma/enums";

// ─────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────

type ProductSnapshot = Serialized<
  Pick<ProductModel, "id" | "name" | "productType" | "sellPriceEtb">
>;

type OrderItemWithRelations = Serialized<OrderItemModel> & {
  product: ProductSnapshot;
  vouchers: Serialized<VoucherCodeModel>[];
};

type OrderWithRelations = Serialized<OrderModel> & {
  items: OrderItemWithRelations[];
  payment: Serialized<PaymentModel> | null;
};

export interface OrderCardProps {
  order: OrderWithRelations;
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

// ─────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────

function copyToClipboard(value: string) {
  if (typeof navigator !== "undefined" && navigator.clipboard) {
    navigator.clipboard.writeText(value).then(
      () => toast.add({ type: "success", title: "Copied" }),
      () => toast.add({ type: "error", title: "Couldn't copy" }),
    );
  }
}

/**
 * Returns the dynamic requirement fields that aren't already shown
 * prominently as playerId / serverId. Matches by value, so it works
 * regardless of the actual field names used by each game.
 */
function getExtraRequirements(
  requirements: unknown,
  playerId: string | null,
  serverId: string | null,
): Array<[string, string]> {
  if (
    !requirements ||
    typeof requirements !== "object" ||
    Array.isArray(requirements)
  ) {
    return [];
  }

  return Object.entries(requirements as Record<string, unknown>)
    .filter(([, value]) => {
      if (typeof value !== "string") return false;
      if (value.length === 0) return false;
      if (playerId && value === playerId) return false;
      if (serverId && value === serverId) return false;
      return true;
    })
    .map(([key, value]) => [key, value as string]);
}

// ─────────────────────────────────────────────
// Voucher row
// ─────────────────────────────────────────────

function VoucherRow({ voucher }: { voucher: Serialized<VoucherCodeModel> }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-2">
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="truncate font-mono text-sm font-semibold">
          {voucher.code}
        </p>
        {voucher.serialNumber ? (
          <p className="truncate text-[11px] text-muted-foreground">
            SN: {voucher.serialNumber}
          </p>
        ) : null}
        {voucher.expiryDate ? (
          <p className="text-[11px] text-muted-foreground">
            Expires {new Date(voucher.expiryDate).toLocaleDateString()}
          </p>
        ) : null}
      </div>
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        onClick={() => copyToClipboard(voucher.code)}
        aria-label={`Copy voucher ${voucher.code}`}
      >
        <IconCopy className="size-3.5" />
      </Button>
    </div>
  );
}

// ─────────────────────────────────────────────
// Per-item block
// ─────────────────────────────────────────────

function OrderItemBlock({ item }: { item: OrderItemWithRelations }) {
  const isVoucher = item.product.productType === "VOUCHER";
  const lineTotal = Number(item.unitPriceEtb) * item.quantity;
  const extras = getExtraRequirements(
    item.requirements,
    item.playerId,
    item.serverId,
  );
  const hasPlayer = Boolean(
    item.playerName || item.playerId || item.serverId || item.playerRegion,
  );

  return (
    <div className="space-y-2">
      {/* Product + price */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="truncate text-sm font-medium">{item.productName}</p>
          <p className="truncate text-xs text-muted-foreground">
            {item.bigCategoryName} / {item.categoryName}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-sm font-semibold tabular-nums">
            {formatPrice(lineTotal)}
          </p>
          <p className="text-xs text-muted-foreground tabular-nums">
            ×{item.quantity} · {formatPrice(item.unitPriceEtb)}
          </p>
        </div>
      </div>

      {/* Player info (topup only) */}
      {!isVoucher && hasPlayer ? (
        <div className="space-y-1 rounded-lg border bg-muted/30 p-2.5">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            <IconUser className="size-3" />
            Player
          </div>
          {item.playerName ? (
            <p className="truncate text-sm font-medium">{item.playerName}</p>
          ) : null}
          <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
            {item.playerId ? (
              <span>
                ID:{" "}
                <span className="font-mono text-foreground">
                  {item.playerId}
                </span>
              </span>
            ) : null}
            {item.serverId ? (
              <span>
                Server:{" "}
                <span className="font-mono text-foreground">
                  {item.serverId}
                </span>
              </span>
            ) : null}
            {item.playerRegion ? (
              <span>
                Region:{" "}
                <span className="text-foreground">{item.playerRegion}</span>
              </span>
            ) : null}
          </div>
          {extras.length > 0 ? (
            <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
              {extras.map(([k, v]) => (
                <span key={k}>
                  {k}: <span className="text-foreground">{v}</span>
                </span>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Voucher codes */}
      {isVoucher && item.vouchers.length > 0 ? (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            <IconTicket className="size-3" />
            Voucher{item.vouchers.length > 1 ? "s" : ""}
          </div>
          {item.vouchers.map((v) => (
            <VoucherRow key={v.id} voucher={v} />
          ))}
        </div>
      ) : null}

      {/* Pending voucher */}
      {isVoucher && item.vouchers.length === 0 ? (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-700 dark:text-amber-400">
          <IconTicket className="mr-1 inline size-3" />
          Your voucher code will be delivered to your Telegram chat shortly.
        </div>
      ) : null}
    </div>
  );
}

// ─────────────────────────────────────────────
// Card
// ─────────────────────────────────────────────

export function OrderCard({ order }: OrderCardProps) {
  const totalUnits = order.items.reduce((sum, item) => sum + item.quantity, 0);

  const dateLabel = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(order.createdAt));

  const shortRef = order.reference.slice(-8).toUpperCase();

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
    >
      <Card className="overflow-hidden">
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <CardTitle className="text-base font-semibold">
                #{shortRef}
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                {dateLabel} · {totalUnits}{" "}
                {totalUnits === 1 ? "item" : "items"}
              </p>
            </div>
            <span
              className={cn(
                "inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                ORDER_STATUS_STYLE[order.status],
              )}
            >
              {ORDER_STATUS_LABEL[order.status]}
            </span>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 pt-0">
          {/* Items */}
          <div className="divide-y">
            {order.items.map((item) => (
              <div key={item.id} className="py-3 first:pt-0 last:pb-0">
                <OrderItemBlock item={item} />
              </div>
            ))}
          </div>

          <Separator />

          {/* Total */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-muted-foreground">Total</span>
            <span className="text-sm font-semibold tabular-nums">
              {formatPrice(order.totalAmountEtb)}
            </span>
          </div>

          {order.status === "AWAITING_PAYMENT" && !order.payment ? (
            <PendingOrderActions
              orderId={order.id}
              reference={order.reference}
              totalAmountEtb={Number(order.totalAmountEtb)}
            />
          ) : null}

          {/* Payment */}
          {order.payment ? (
            <div className="space-y-1 rounded-lg border bg-muted/30 p-2.5 text-xs">
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Payment</span>
                <span
                  className={cn(
                    "font-medium",
                    PAYMENT_STATUS_STYLE[order.payment.status],
                  )}
                >
                  {PAYMENT_STATUS_LABEL[order.payment.status]}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Receipt</span>
                <span className="truncate font-mono text-foreground">
                  {order.payment.receiptReference}
                </span>
              </div>
              {order.payment.verifiedAt ? (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Verified</span>
                  <span className="text-foreground">
                    {new Date(order.payment.verifiedAt).toLocaleString()}
                  </span>
                </div>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </motion.div>
  );
}

// ─────────────────────────────────────────────
// Skeleton
// ─────────────────────────────────────────────

export function OrderCardSkeleton() {
  return (
    <div className="rounded-xl border p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-40" />
        </div>
        <Skeleton className="h-5 w-24 rounded-full" />
      </div>
      <div className="space-y-3">
        <div className="space-y-1.5">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </div>
        <Skeleton className="h-14 w-full rounded-lg" />
      </div>
      <div className="mt-3 flex items-center justify-between">
        <Skeleton className="h-3 w-12" />
        <Skeleton className="h-4 w-20" />
      </div>
    </div>
  );
}
