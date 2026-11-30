"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  IconEye,
  IconRefresh,
  IconShoppingCart,
  IconHeart,
  IconCreditCard,
} from "@tabler/icons-react";
import { getUserDetails, type AdminUserDetails } from "@/actions/admin";
import type {
  OrderStatus,
  PaymentStatus,
} from "@/generated/prisma/enums";

interface UserDetailsDialogProps {
  userId: string;
  userName: string;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function statusClasses(status: string) {
  switch (status) {
    case "COMPLETED":
    case "VERIFIED":
      return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400";
    case "FAILED":
    case "CANCELLED":
    case "REFUNDED":
      return "bg-red-500/15 text-red-700 dark:text-red-400";
    case "PAID":
    case "PROCESSING":
      return "bg-blue-500/15 text-blue-700 dark:text-blue-400";
    case "MANUAL_REVIEW":
    case "PENDING":
    case "VERIFYING":
    case "PARTIALLY_REFUNDED":
    case "AWAITING_PAYMENT":
      return "bg-amber-500/15 text-amber-700 dark:text-amber-400";
    default:
      return "bg-muted text-muted-foreground";
  }
}

function StatusPill({ status }: { status: string }) {
  return (
    <span
      className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${statusClasses(status)}`}
    >
      {status}
    </span>
  );
}

function Section({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
        {icon}
        <span>{title}</span>
      </div>
      {children}
    </section>
  );
}

function DetailSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 5 }).map((_, i) => (
        <Skeleton key={i} className="h-16 w-full" />
      ))}
    </div>
  );
}

export function UserDetailsDialog({
  userId,
  userName,
}: UserDetailsDialogProps) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<AdminUserDetails | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getUserDetails(userId);
      setData(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load details.",
      );
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (open && !data && !loading) {
      void load();
    }
  }, [open, data, loading, load]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={<Button variant="outline" size="sm" aria-label={`View ${userName}`} />}
      >
        <IconEye className="size-4" />
        View
      </DialogTrigger>
      <DialogContent className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="border-b px-4 py-3">
          <DialogTitle className="truncate pr-8">{userName}</DialogTitle>
          <DialogDescription>
            {data?.user
              ? `Telegram ${data.user.telegramId} · Joined ${formatDate(data.user.createdAt)}`
              : "Orders, favourites, and payments for this account."}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-4">
          {loading && <DetailSkeleton />}

          {!loading && error && (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <p className="text-sm text-muted-foreground">{error}</p>
              <Button variant="outline" size="sm" onClick={() => void load()}>
                <IconRefresh className="size-4" />
                Retry
              </Button>
            </div>
          )}

          {!loading && !error && data && (
            <>
              <Section
                icon={<IconShoppingCart className="size-4" />}
                title={`Orders (${data.orders.length})`}
              >
                {data.orders.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No orders.</p>
                ) : (
                  <ul className="space-y-2">
                    {data.orders.map((order) => {
                      const itemSummary =
                        order.items.length === 0
                          ? "No items"
                          : order.items.length === 1
                            ? order.items[0].productName
                            : `${order.items[0].productName} +${order.items.length - 1} more`;
                      return (
                        <li
                          key={order.id}
                          className="rounded-lg border bg-muted/30 p-3 text-sm"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-mono text-xs">
                              {order.reference}
                            </span>
                            <StatusPill status={order.status} />
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-2">
                            <span className="truncate text-muted-foreground">
                              {itemSummary}
                            </span>
                            <span className="shrink-0 font-medium">
                              {order.totalAmountEtb} ETB
                            </span>
                          </div>
                          <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                            <span>{formatDate(order.createdAt)}</span>
                            {order.payment ? (
                              <span>payment {order.payment.status}</span>
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Section>

              <Section
                icon={<IconHeart className="size-4" />}
                title={`Favourites (${data.favourites.length})`}
              >
                {data.favourites.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No favourites.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {data.favourites.map((fav) => {
                      const unavailable =
                        !fav.product.isActive || !fav.product.inStock;
                      return (
                        <li
                          key={fav.id}
                          className="rounded-lg border bg-muted/30 p-3 text-sm"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-medium">
                              {fav.product.name}
                            </span>
                            <span className="shrink-0 font-medium">
                              {fav.product.sellPriceEtb} ETB
                            </span>
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                            <span className="truncate">
                              {fav.product.category.bigCategory.name} ·{" "}
                              {fav.product.category.name}
                            </span>
                            {unavailable ? (
                              <span className="shrink-0 text-destructive">
                                unavailable
                              </span>
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Section>

              <Section
                icon={<IconCreditCard className="size-4" />}
                title={`Payments (${data.payments.length})`}
              >
                {data.payments.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No payments.</p>
                ) : (
                  <ul className="space-y-2">
                    {data.payments.map((payment) => (
                      <li
                        key={payment.id}
                        className="rounded-lg border bg-muted/30 p-3 text-sm"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-mono text-xs">
                            {payment.receiptReference}
                          </span>
                          <StatusPill status={payment.status} />
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <span className="truncate text-muted-foreground">
                            Order {payment.order.reference}
                          </span>
                          <span className="shrink-0 font-medium">
                            {payment.amountEtb} ETB
                          </span>
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">
                          {formatDate(payment.createdAt)}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}