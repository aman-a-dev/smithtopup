"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  IconRefresh,
  IconShoppingCart,
  IconHeart,
  IconCreditCard,
  IconHandClick,
} from "@tabler/icons-react";
import { getUserDetails, type AdminUserDetails } from "@/actions/admin";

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
  open,
  onOpenChange,
}: {
  userId: string;
  userName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [requestId, setRequestId] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    data?: AdminUserDetails;
    error?: string;
  } | null>(null);
  const requestKey = `${userId}:${requestId}`;
  const currentResult = result?.key === requestKey ? result : null;
  const data = currentResult?.data ?? null;
  const error = currentResult?.error ?? null;
  const loading = open && Boolean(userId) && currentResult === null;

  // Fetch once per user/request; retry advances the request key.
  useEffect(() => {
    if (!open || !userId || result?.key === requestKey) return;
    let cancelled = false;
    void getUserDetails(userId)
      .then((details) => {
        if (!cancelled) setResult({ key: requestKey, data: details });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setResult({
            key: requestKey,
            error: err instanceof Error ? err.message : "Failed to load details.",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, userId, requestKey, result]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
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
              <Button variant="outline" size="sm" onClick={() => setRequestId((id) => id + 1)}>
                <IconRefresh className="size-4" />
                Retry
              </Button>
            </div>
          )}

          {!loading && !error && data && (
            <>
              <div className="flex items-center gap-3 rounded-xl border bg-muted/30 p-3">
                <Avatar className="size-11 shrink-0">
                  {data.user.avatar?.match(/^https?:\/\//) ? <AvatarImage src={data.user.avatar} alt={data.user.name ?? "User"} referrerPolicy="no-referrer" /> : null}
                  <AvatarFallback>{(data.user.name ?? data.user.username ?? data.user.telegramId).slice(0, 2).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="truncate font-medium">{data.user.name ?? "Unnamed user"}</p>
                  <p className="truncate text-xs text-muted-foreground">{data.user.username ? `@${data.user.username}` : `TG ${data.user.telegramId}`}</p>
                </div>
              </div>
              {/* — unchanged body: Orders / Favourites / Payments sections — */}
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
                icon={<IconHandClick className="size-4" />}
                title={`Manual orders (${data.manualOrders.length})`}
              >
                {data.manualOrders.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No manual orders.</p>
                ) : (
                  <ul className="space-y-2">
                    {data.manualOrders.map((order) => (
                      <li key={order.id} className="rounded-lg border bg-muted/30 p-3 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-mono text-xs">{order.reference}</span>
                          <StatusPill status={order.status} />
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <span className="truncate text-muted-foreground">{order.productName}</span>
                          <span className="shrink-0 font-medium">{order.totalAmountEtb} ETB</span>
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">{formatDate(order.createdAt)}</div>
                      </li>
                    ))}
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
                            Order {payment.order?.reference ?? payment.manualOrder?.reference ?? "—"}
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
