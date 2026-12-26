"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { IconCreditCard, IconTrash } from "@tabler/icons-react";
import { deleteAwaitingPaymentOrder, submitReceiptAndFulfill } from "@/actions/user";
import { PaymentGuide } from "@/components/blocks/payment-guide";
import { PaymentMethodPicker } from "@/components/blocks/payment-method-picker";
import type { PaymentMethodKey } from "@/lib/payment-methods";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { extractReceiptUrlFromInput, receiptProviderLabel } from "@/lib/receipt-url";
import { formatPrice } from "@/lib/utils";

export function PendingOrderActions({ orderId, reference, totalAmountEtb }: { orderId: string; reference: string; totalAmountEtb: string | number }) {
  const router = useRouter();
  const [resumeOpen, setResumeOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [receiptInput, setReceiptInput] = useState("");
  const [chosenMethod, setChosenMethod] = useState<PaymentMethodKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const detected = extractReceiptUrlFromInput(receiptInput);

  function submitReceipt(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        const result = await submitReceiptAndFulfill({ orderId, receiptInput: receiptInput.trim(), chosenMethod: chosenMethod ?? undefined });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setResumeOpen(false);
        setReceiptInput("");
        router.refresh();
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Couldn't verify the receipt.");
      }
    });
  }

  function cancelOrder() {
    startTransition(async () => {
      const result = await deleteAwaitingPaymentOrder(orderId);
      if (!result.ok) {
        setError(result.error);
        setCancelOpen(false);
        return;
      }
      setCancelOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => { setError(null); setResumeOpen(true); }}>
          <IconCreditCard className="size-4" /> Continue payment
        </Button>
        <Button size="sm" variant="outline" onClick={() => { setError(null); setCancelOpen(true); }}>
          <IconTrash className="size-4" /> Cancel order
        </Button>
      </div>

      <Dialog open={resumeOpen} onOpenChange={setResumeOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Continue payment</DialogTitle>
            <DialogDescription>Order {reference} · {formatPrice(totalAmountEtb)}. Transfer this amount or more; any extra is treated as a tip.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <PaymentGuide />
            <form onSubmit={submitReceipt} className="space-y-3">
              <PaymentMethodPicker chosen={chosenMethod} onChosenChange={setChosenMethod} detected={detected?.provider ?? null} disabled={busy} />
              <label htmlFor={`receipt-${orderId}`} className="text-xs font-medium text-muted-foreground">Paste the payment message or receipt URL</label>
              <textarea id={`receipt-${orderId}`} value={receiptInput} onChange={(event) => setReceiptInput(event.target.value)} rows={4} disabled={busy} required className="flex min-h-24 w-full resize-y rounded-lg border border-input bg-background px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50" placeholder="Paste your Telebirr, COOPay Ebirr, or Kaafi Ebirr receipt URL or the message containing it." />
              {detected ? <p className="text-xs text-primary">Detected: {receiptProviderLabel(detected.provider)}</p> : null}
              {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
              <DialogFooter>
                <Button type="submit" disabled={busy || !receiptInput.trim()}>{busy ? "Verifying…" : "Verify payment"}</Button>
              </DialogFooter>
            </form>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Cancel this order?</DialogTitle>
            <DialogDescription>This permanently deletes order {reference}. You can place a new order later.</DialogDescription>
          </DialogHeader>
          {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelOpen(false)} disabled={busy}>Keep order</Button>
            <Button variant="destructive" onClick={cancelOrder} disabled={busy}>{busy ? "Deleting…" : "Delete order"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
