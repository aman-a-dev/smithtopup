"use client";

import { useEffect, useState } from "react";
import {
  getPaymentDetails,
  verifyPaymentManually,
  rejectPaymentManually,
  type AdminPaymentDetails,
} from "@/actions/admin";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { cn, formatPrice } from "@/lib/utils";
import {
  formatOrderStatus,
  formatPaymentStatus,
  orderStatusClass,
  paymentStatusClass,
  manualOrderStatusClass,
  formatManualOrderStatus,
} from "@/lib/order-status";
import {
  IconAlertTriangle,
  IconCheck,
  IconRefresh,
  IconX,
} from "@tabler/icons-react";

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

export function PaymentDetailsDialog({
  paymentId,
  open,
  onOpenChange,
  onUpdated,
}: {
  paymentId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdated: () => void;
}) {
  const [details, setDetails] = useState<AdminPaymentDetails | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [acting, setActing] = useState<"verify" | "reject" | null>(null);
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectError, setRejectError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !paymentId) return;
    let cancelled = false;

    setLoading(true);
    setLoadError(null);
    setDetails(null);
    setShowRejectForm(false);
    setRejectReason("");
    setRejectError(null);

    void getPaymentDetails(paymentId)
      .then((data) => {
        if (!cancelled) setDetails(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : "Failed to load payment.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, paymentId]);

  const handleVerify = async () => {
    if (!details || acting) return;
    setActing("verify");
    try {
      const result = await verifyPaymentManually({ paymentId: details.id });
      if (!result.ok) {
        toast.add({
          title: "Couldn't verify payment",
          description: result.error,
          type: "error",
        });
        return;
      }
      toast.add({
        title: "Payment verified",
        description: `${details.kind === "manual" ? "Manual order" : "Order"} ${details.order?.reference ?? details.manualOrder?.reference ?? ""} is now marked as paid.`,
        type: "success",
      });
      onUpdated();
      onOpenChange(false);
    } catch (err) {
      toast.add({
        title: "Couldn't verify payment",
        description:
          err instanceof Error ? err.message : "Something went wrong.",
        type: "error",
      });
    } finally {
      setActing(null);
    }
  };

  const handleReject = async () => {
    if (!details || acting) return;
    const reason = rejectReason.trim();
    if (!reason) {
      setRejectError("Please enter a reason.");
      return;
    }
    setActing("reject");
    setRejectError(null);
    try {
      const result = await rejectPaymentManually({
        paymentId: details.id,
        reason,
      });
      if (!result.ok) {
        setRejectError(result.error);
        toast.add({
          title: "Couldn't reject payment",
          description: result.error,
          type: "error",
        });
        return;
      }
      toast.add({
        title: "Payment rejected",
        description: `${details.kind === "manual" ? "Manual order" : "Order"} ${details.order?.reference ?? details.manualOrder?.reference ?? ""} was cancelled.`,
        type: "success",
      });
      onUpdated();
      onOpenChange(false);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Something went wrong.";
      setRejectError(message);
      toast.add({
        title: "Couldn't reject payment",
        description: message,
        type: "error",
      });
    } finally {
      setActing(null);
    }
  };

  const canAct = details && details.status !== "VERIFIED";

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!acting) onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {loading ? "Loading payment…" : "Payment details"}
          </DialogTitle>
          <DialogDescription>
            {details
              ? `Receipt ${details.receiptReference} · ${new Date(
                details.createdAt,
              ).toLocaleString()}`
              : "Full record of the payment and its linked order."}
          </DialogDescription>
        </DialogHeader>

        {loading && (
          <div className="space-y-3">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        )}

        {!loading && loadError && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
            <p className="flex items-center gap-2 font-medium text-destructive">
              <IconAlertTriangle className="size-4" />
              Couldn&apos;t load payment
            </p>
            <p className="mt-1 text-muted-foreground">{loadError}</p>
          </div>
        )}

        {!loading && details && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <Pill className={paymentStatusClass(details.status)}>
                {formatPaymentStatus(details.status)}
              </Pill>
              {details.order ? (
                <Pill className={orderStatusClass(details.order.status)}>
                  Order: {formatOrderStatus(details.order.status)}
                </Pill>
              ) : details.manualOrder ? (
                <Pill className={manualOrderStatusClass(details.manualOrder.status)}>
                  Manual order: {formatManualOrderStatus(details.manualOrder.status)}
                </Pill>
              ) : null}
              <span className="ml-auto text-lg font-semibold tabular-nums">
                {formatPrice(details.amountEtb)}
              </span>
            </div>

            <div className="space-y-1 rounded-xl border bg-muted/30 p-3 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">{details.kind === "manual" ? "Manual order" : "Order reference"}</span>
                <span className="font-mono text-xs">
                  {details.order?.reference ?? details.manualOrder?.reference ?? "—"}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Order total</span>
                <span className="tabular-nums">
                  {formatPrice(details.order?.totalAmountEtb ?? details.manualOrder?.totalAmountEtb ?? details.amountEtb)}
                </span>
              </div>
              {details.manualOrder ? (
                <>
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">Product</span>
                    <span className="truncate">{details.manualOrder.productName} × {details.manualOrder.quantity}</span>
                  </div>
                  {details.manualOrder.email ? (
                    <div className="flex justify-between gap-3"><span className="text-muted-foreground">Email</span><span className="truncate">{details.manualOrder.email}</span></div>
                  ) : null}
                  {details.manualOrder.username ? (
                    <div className="flex justify-between gap-3"><span className="text-muted-foreground">Username</span><span className="truncate">{details.manualOrder.username}</span></div>
                  ) : null}
                  {details.manualOrder.password ? (
                    <div className="flex justify-between gap-3"><span className="text-muted-foreground">Password</span><span className="font-mono text-xs">{details.manualOrder.password}</span></div>
                  ) : null}
                </>
              ) : null}
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Placed</span>
                <span>{new Date(details.order?.createdAt ?? details.manualOrder?.createdAt ?? details.createdAt).toLocaleString()}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Verification tries</span>
                <span className="tabular-nums">
                  {details.verificationAttempts}
                </span>
              </div>
              {details.verifiedAt ? (
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">Verified at</span>
                  <span>{new Date(details.verifiedAt).toLocaleString()}</span>
                </div>
              ) : null}
            </div>

            <div className="space-y-1">
              <h4 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Customer
              </h4>
              <div className="flex items-start justify-between gap-3 text-sm">
                <div className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">
                    {(details.order?.user ?? details.manualOrder?.user)?.name ?? "Unnamed user"}
                  </span>
                  {(details.order?.user ?? details.manualOrder?.user)?.username ? (
                    <span className="truncate text-xs text-muted-foreground">
                      @{(details.order?.user ?? details.manualOrder?.user)?.username}
                    </span>
                  ) : null}
                </div>
                <span className="shrink-0 font-mono text-xs text-muted-foreground">
                  TG: {(details.order?.user ?? details.manualOrder?.user)?.telegramId ?? "—"}
                </span>
              </div>
            </div>

            {details.order && details.order.items.length > 0 ? (
              <div className="space-y-1">
                <h4 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Items ({details.order.items.length})
                </h4>
                <ul className="divide-y overflow-hidden rounded-xl border bg-card">
                  {details.order.items.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-start justify-between gap-3 p-3 text-sm"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">
                          {item.productName}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {item.quantity} × {formatPrice(Number(item.unitPriceEtb))}
                          {item.providerStatus ? (
                            <> · Provider: {item.providerStatus}</>
                          ) : null}
                        </div>
                      </div>
                      <span className="shrink-0 font-medium tabular-nums">
                        {formatPrice(Number(item.unitPriceEtb) * item.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {details.failureReason ? (
              <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm">
                <p className="font-medium text-destructive">Failure reason</p>
                <p className="mt-1 text-foreground/80">
                  {details.failureReason}
                </p>
              </div>
            ) : null}

            {details.providerRaw ? (
              <details className="rounded-xl border bg-muted/30">
                <summary className="cursor-pointer p-3 text-xs font-medium text-muted-foreground select-none">
                  Raw provider response
                </summary>
                <pre className="max-h-60 overflow-auto p-3 text-xs leading-relaxed whitespace-pre-wrap">
                  {JSON.stringify(details.providerRaw, null, 2)}
                </pre>
              </details>
            ) : null}

            {showRejectForm ? (
              <div className="space-y-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3">
                <label
                  htmlFor="reject-reason"
                  className="text-xs font-medium text-foreground"
                >
                  Reason for rejecting (shown to the customer)
                </label>
                <textarea
                  id="reject-reason"
                  value={rejectReason}
                  onChange={(e) => {
                    setRejectReason(e.target.value);
                    setRejectError(null);
                  }}
                  rows={3}
                  disabled={acting === "reject"}
                  className="w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50"
                  placeholder="e.g. Receipt does not match the amount on this order."
                  autoFocus
                />
                {rejectError ? (
                  <p className="text-xs text-destructive" role="alert">
                    {rejectError}
                  </p>
                ) : null}
                <div className="flex justify-end gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setShowRejectForm(false);
                      setRejectError(null);
                    }}
                    disabled={acting === "reject"}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => void handleReject()}
                    disabled={acting === "reject"}
                  >
                    {acting === "reject" ? (
                      <Spinner className="size-4" />
                    ) : (
                      <IconX className="size-4" />
                    )}
                    Confirm reject
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={acting !== null}
          >
            Close
          </Button>

          {canAct && !showRejectForm ? (
            <>
              <Button
                variant="destructive"
                onClick={() => setShowRejectForm(true)}
                disabled={acting !== null}
              >
                <IconX className="size-4" />
                Reject
              </Button>
              <Button
                onClick={() => void handleVerify()}
                disabled={acting !== null}
              >
                {acting === "verify" ? (
                  <Spinner className="size-4" />
                ) : (
                  <IconCheck className="size-4" />
                )}
                Verify
              </Button>
            </>
          ) : null}

          {loadError && !loading ? (
            <Button
              variant="outline"
              onClick={() => {
                if (paymentId) {
                  onOpenChange(false);
                  setTimeout(() => onOpenChange(true), 0);
                }
              }}
            >
              <IconRefresh className="size-4" />
              Retry
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}