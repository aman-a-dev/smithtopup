"use client";

import { useState, useTransition } from "react";
import type { AdminOrder } from "@/actions/admin";
import { retryShop2TopupOrder } from "@/actions/admin";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { IconRefresh } from "@tabler/icons-react";

function isRetryCandidate(order: AdminOrder) {
  if (!(["MANUAL_REVIEW", "FAILED", "REFUNDED"] as string[]).includes(order.status)) return false;
  if (order.payment?.status !== "VERIFIED" || order.items.length !== 1) return false;
  const [item] = order.items;
  if (!item || ["COMPLETED", "PENDING", "PARTIAL"].includes(item.providerStatus ?? "")) return false;
  if (item.subTransactions.some((sub) => sub.status === "COMPLETED")) return false;
  if (item.vouchers.some((voucher) => voucher.deliveredAt !== null)) return false;
  const startsNewAttempt =
    !item.providerOrderId || order.status === "REFUNDED" || item.providerStatus === "REFUNDED";
  if (
    startsNewAttempt &&
    item.subTransactions.some((sub) => !["REFUNDED", "FAILED"].includes(sub.status))
  ) return false;
  return true;
}

export function RetryTopupButton({
  order,
  onUpdated,
}: {
  order: AdminOrder;
  onUpdated: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  if (!isRetryCandidate(order)) return null;

  function confirmRetry() {
    startTransition(async () => {
      const loadingId = toast.add({
        type: "loading",
        title: "Submitting order to Shop2Topup…",
        timeout: 0,
      });
      try {
        const result = await retryShop2TopupOrder({ orderId: order.id });
        if (!result.ok) {
          toast.add({ type: "error", title: "Top-up retry not completed", description: result.error });
          return;
        }
        toast.add({
          type: "success",
          title: "Top-up submitted",
          description: `Shop2Topup status: ${result.status}.`,
        });
        setOpen(false);
        onUpdated();
      } catch (error) {
        toast.add({
          type: "error",
          title: "Top-up retry failed",
          description: error instanceof Error ? error.message : "Please refresh the order and try again.",
        });
      } finally {
        toast.close(loadingId);
      }
    });
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        aria-label={`Retry Shop2Topup for ${order.reference}`}
      >
        <IconRefresh className="size-3.5" />
        Topup
      </Button>
      <Dialog open={open} onOpenChange={pending ? undefined : setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Retry this top-up?</DialogTitle>
            <DialogDescription>
              This submits the verified order for <strong>{order.reference}</strong> to Shop2Topup again. A refunded order uses a new supplier order ID and may debit the Shop2Topup wallet again. This action does not add funds to that wallet or charge the customer a second time. Continue only if you intend to retry fulfillment.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button onClick={confirmRetry} disabled={pending}>
              {pending ? <Spinner className="size-4" /> : null}
              Topup now
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
