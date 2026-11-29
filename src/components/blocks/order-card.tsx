"use client";

import { motion } from "motion/react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "cn";
import { formatPrice, type Serialized } from "@/lib/utils";
import type {
  OrderItemModel,
  OrderModel,
  PaymentModel,
} from "@/generated/prisma/models";
import type { OrderStatus, PaymentStatus } from "@/generated/prisma/enums";

type OrderWithRelations = Serialized<OrderModel> & {
  items: Serialized<OrderItemModel>[];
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

const MAX_VISIBLE_ITEMS = 3;

// ─────────────────────────────────────────────
// Card
// ─────────────────────────────────────────────

export function OrderCard({ order }: OrderCardProps) {
  const totalUnits = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const visibleItems = order.items.slice(0, MAX_VISIBLE_ITEMS);
  const hiddenCount = order.items.length - visibleItems.length;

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
      <Card className="overflow-hidden transition-colors hover:bg-muted/30">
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

        <CardContent className="space-y-3 pt-0">
          <ul className="space-y-1.5">
            {visibleItems.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 text-sm"
              >
                <span className="truncate">{item.productName}</span>
                <span className="shrink-0 text-muted-foreground tabular-nums">
                  ×{item.quantity}
                </span>
              </li>
            ))}
            {hiddenCount > 0 && (
              <li className="text-xs text-muted-foreground">
                +{hiddenCount} more {hiddenCount === 1 ? "item" : "items"}
              </li>
            )}
          </ul>

          <Separator />

          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-muted-foreground">Total</span>
            <span className="text-sm font-semibold tabular-nums">
              {formatPrice(order.totalAmountEtb)}
            </span>
          </div>

          {order.payment ? (
            <div className="flex items-center justify-between gap-3 text-xs">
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
      <div className="space-y-2">
        <Skeleton className="h-3.5 w-3/4" />
        <Skeleton className="h-3.5 w-2/3" />
      </div>
      <div className="mt-3 flex items-center justify-between">
        <Skeleton className="h-3 w-12" />
        <Skeleton className="h-4 w-20" />
      </div>
    </div>
  );
}