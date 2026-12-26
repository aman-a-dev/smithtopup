"use client";

import { motion } from "motion/react";
import { IconReceiptRefund } from "@tabler/icons-react";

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
import type { PaymentStatus } from "@/generated/prisma/enums";

type OrderItemForPayment = Serialized<OrderItemModel> & {
  product: { name: string };
};

type PaymentWithRelations = Serialized<PaymentModel> & {
  order: (Serialized<OrderModel> & {
    items: OrderItemForPayment[];
  }) | null;
  manualOrder?: { id: string; reference: string; productName: string; quantity: number } | null;
};

export interface PaymentCardProps {
  payment: PaymentWithRelations;
}

// ─────────────────────────────────────────────
// Status maps
// ─────────────────────────────────────────────

const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  PENDING: "Pending",
  VERIFYING: "Verifying",
  VERIFIED: "Verified",
  MANUAL_REVIEW: "In review",
  FAILED: "Failed",
};

const PAYMENT_STATUS_STYLE: Record<PaymentStatus, string> = {
  PENDING:
    "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  VERIFYING:
    "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400",
  VERIFIED:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  MANUAL_REVIEW:
    "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-400",
  FAILED: "border-destructive/30 bg-destructive/10 text-destructive",
};

const MAX_VISIBLE_ITEMS = 3;

// ─────────────────────────────────────────────
// Card
// ─────────────────────────────────────────────

export function PaymentCard({ payment }: PaymentCardProps) {
  const items = payment.order?.items ?? (payment.manualOrder ? [{ id: payment.manualOrder.id, productName: payment.manualOrder.productName, quantity: payment.manualOrder.quantity, unitPriceEtb: payment.amountEtb, product: { name: payment.manualOrder.productName } } as unknown as OrderItemForPayment] : []);
  const visibleItems = items.slice(0, MAX_VISIBLE_ITEMS);
  const hiddenCount = items.length - visibleItems.length;

  const dateLabel = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(payment.createdAt));

  const shortRef = payment.receiptReference.slice(-8).toUpperCase();
  const orderShortRef = (payment.order?.reference ?? payment.manualOrder?.reference ?? '').slice(-8).toUpperCase();

  const showAttempts =
    payment.verificationAttempts > 0 && payment.status !== "VERIFIED";
  const showFailure =
    payment.failureReason &&
    (payment.status === "FAILED" || payment.status === "MANUAL_REVIEW");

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
              <CardTitle className="flex items-center gap-1.5 text-base font-semibold">
                <IconReceiptRefund
                  aria-hidden
                  className="size-4 text-muted-foreground"
                />
                <span className="font-mono text-sm tracking-tight">
                  {shortRef}
                </span>
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                {dateLabel} · {payment.manualOrder && !payment.order ? 'Manual order' : 'Order'} #{orderShortRef}
              </p>
            </div>

            <span
              className={cn(
                "inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                PAYMENT_STATUS_STYLE[payment.status],
              )}
            >
              {PAYMENT_STATUS_LABEL[payment.status]}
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
            <span className="text-sm text-muted-foreground">Amount</span>
            <span className="text-sm font-semibold tabular-nums">
              {formatPrice(payment.amountEtb)}
            </span>
          </div>

          {showAttempts ? (
            <p className="text-xs text-muted-foreground">
              Verification attempt {payment.verificationAttempts}
            </p>
          ) : null}

          {showFailure ? (
            <p className="line-clamp-2 text-xs text-muted-foreground">
              {payment.failureReason}
            </p>
          ) : null}
        </CardContent>
      </Card>
    </motion.div>
  );
}

// ─────────────────────────────────────────────
// Skeleton
// ─────────────────────────────────────────────

export function PaymentCardSkeleton() {
  return (
    <div className="rounded-xl border p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-3 w-40" />
        </div>
        <Skeleton className="h-5 w-20 rounded-full" />
      </div>
      <div className="space-y-2">
        <Skeleton className="h-3.5 w-3/4" />
        <Skeleton className="h-3.5 w-2/3" />
      </div>
      <div className="mt-3 flex items-center justify-between">
        <Skeleton className="h-3 w-14" />
        <Skeleton className="h-4 w-20" />
      </div>
    </div>
  );
}