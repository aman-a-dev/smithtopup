"use client";

import { useState, useTransition } from "react";
import type { AdminOrder } from "@/actions/admin";
import { retryGTopupOrder, retryShop2TopupOrder } from "@/actions/admin";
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

type RetryProvider = "shop2topup" | "gtopup";

const GTOPUP_MAPPED_PRODUCT_IDS = new Set([
  28, 29, 30, 31, 32, 4048, 4049, 4050, 5500, 5501, 5502, 5503, 5504, 5505, 5506,
]);

function isGTopupEligible(order: AdminOrder) {
  const item = order.items[0];
  return Boolean(
    item &&
    item.product.category.bigCategory.providerId === 2 &&
    item.product.category.providerId === 4 &&
    item.product.providerItemId != null &&
    GTOPUP_MAPPED_PRODUCT_IDS.has(item.product.providerItemId) &&
    item.quantity === 1,
  );
}

function isRetryCandidate(order: AdminOrder) {
  if (!( ["MANUAL_REVIEW", "FAILED", "REFUNDED"] as string[]).includes(order.status)) return false;
  if (order.payment?.status !== "VERIFIED" || order.items.length !== 1) return false;
  const [item] = order.items;
  if (!item || ["COMPLETED", "PENDING", "PARTIAL"].includes(item.providerStatus ?? "")) return false;
  if (item.vouchers.some((voucher) => voucher.deliveredAt !== null)) return false;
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
  const [provider, setProvider] = useState<RetryProvider>("shop2topup");
  const [pending, startTransition] = useTransition();
  const gtopupEligible = isGTopupEligible(order);
  if (!isRetryCandidate(order)) return null;

  function confirmRetry() {
    startTransition(async () => {
      const loadingId = toast.add({
        type: "loading",
        title: `Submitting order through ${provider === "gtopup" ? "GTopup" : "Shop2Topup"}…`,
        timeout: 0,
      });
      try {
        const result = provider === "gtopup"
          ? await retryGTopupOrder({ orderId: order.id })
          : await retryShop2TopupOrder({ orderId: order.id });
        if (!result.ok) {
          toast.add({ type: "error", title: "Top-up retry not completed", description: result.error });
          return;
        }
        toast.add({
          type: "success",
          title: "Top-up submitted",
          description: `${provider === "gtopup" ? "GTopup" : "Shop2Topup"} status: ${result.status}.`,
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
        aria-label={`Retry top-up for ${order.reference}`}
      >
        <IconRefresh className="size-3.5" />
        Topup
      </Button>
      <Dialog open={open} onOpenChange={pending ? undefined : setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Choose fulfillment provider</DialogTitle>
            <DialogDescription>
              Choose how to retry the verified order <strong>{order.reference}</strong>. This does not charge the customer again. Never retry a request that may already have been accepted by the provider.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button
              type="button"
              variant={provider === "shop2topup" ? "default" : "outline"}
              aria-pressed={provider === "shop2topup"}
              onClick={() => setProvider("shop2topup")}
            >
              Shop2Topup
            </Button>
            {gtopupEligible ? (
              <Button
                type="button"
                variant={provider === "gtopup" ? "default" : "outline"}
                aria-pressed={provider === "gtopup"}
                onClick={() => setProvider("gtopup")}
              >
                GTopup
              </Button>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">
            {provider === "gtopup"
              ? "Available only for mapped Free Fire products; the server verifies current package and service availability before submitting."
              : "A refunded order may use a new supplier order ID and debit the Shop2Topup wallet again."}
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button onClick={confirmRetry} disabled={pending}>
              {pending ? <Spinner className="size-4" /> : null}
              Retry with {provider === "gtopup" ? "GTopup" : "Shop2Topup"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
