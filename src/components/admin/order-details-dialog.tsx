"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AdminOrder } from "@/actions/admin";
import {
  formatOrderStatus,
  formatPaymentStatus,
  orderStatusClass,
  paymentStatusClass,
} from "@/lib/order-status";
import { formatPrice } from "@/lib/utils";
import { cn } from "@/lib/utils";

function Pill({
  className,
  children,
}: {
  className: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function OrderDetailsDialog({
  order,
  open,
  onOpenChange,
}: {
  order: AdminOrder | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!order) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="font-mono text-sm">
            {order.reference}
          </DialogTitle>
          <DialogDescription>
            Placed {new Date(order.createdAt).toLocaleString()}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {/* status row */}
          <div className="flex flex-wrap items-center gap-2">
            <Pill className={orderStatusClass(order.status)}>
              {formatOrderStatus(order.status)}
            </Pill>
            {order.payment ? (
              <Pill className={paymentStatusClass(order.payment.status)}>
                Payment: {formatPaymentStatus(order.payment.status)}
              </Pill>
            ) : (
              <Pill className="bg-muted text-muted-foreground">
                No payment
              </Pill>
            )}
          </div>

          {/* totals */}
          <div className="rounded-xl border bg-muted/30 p-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Order total</span>
              <span className="font-medium tabular-nums">
                {formatPrice(order.totalAmountEtb)}
              </span>
            </div>
            {order.payment ? (
              <div className="mt-1 flex justify-between">
                <span className="text-muted-foreground">Paid amount</span>
                <span className="font-medium tabular-nums">
                  {formatPrice(order.payment.amountEtb)}
                </span>
              </div>
            ) : null}
          </div>

          {/* customer */}
          <div className="space-y-2">
            <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Customer
            </h4>
            <div className="flex items-start justify-between gap-3 text-sm">
              <div className="flex min-w-0 flex-col">
                <span className="truncate font-medium">
                  {order.user.name ?? "Unnamed user"}
                </span>
                {order.user.username ? (
                  <span className="truncate text-xs text-muted-foreground">
                    @{order.user.username}
                  </span>
                ) : null}
              </div>
              <span className="shrink-0 font-mono text-xs text-muted-foreground">
                TG: {order.user.telegramId}
              </span>
            </div>
          </div>

          {/* items */}
          <div className="space-y-2">
            <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Items ({order.items.length})
            </h4>
            <ul className="divide-y overflow-hidden rounded-xl border bg-card">
              {order.items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-3 p-3 text-sm"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">
                      {item.productName}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {item.quantity} × {formatPrice(item.unitPriceEtb)}
                      {item.providerStatus ? (
                        <> · Provider: {item.providerStatus}</>
                      ) : null}
                    </div>
                  </div>
                  <span className="shrink-0 font-medium tabular-nums">
                    {formatPrice(item.quantity * item.unitPriceEtb)}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {order.payment?.verifiedAt ? (
            <p className="text-xs text-muted-foreground">
              Payment verified{" "}
              {new Date(order.payment.verifiedAt).toLocaleString()}
            </p>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}