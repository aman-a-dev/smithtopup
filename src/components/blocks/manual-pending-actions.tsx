"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { IconCreditCard } from "@tabler/icons-react";
import { submitManualReceipt } from "@/actions/manual";
import { PaymentGuide } from "@/components/blocks/payment-guide";
import { PaymentMethodPicker } from "@/components/blocks/payment-method-picker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { PaymentMethodKey } from "@/lib/payment-methods";
import { extractReceiptUrlFromInput, receiptProviderLabel } from "@/lib/receipt-url";
import { formatPrice } from "@/lib/utils";

export function ManualPendingActions({ orderId, reference, totalAmountEtb }: { orderId: string; reference: string; totalAmountEtb: string | number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [receiptInput, setReceiptInput] = useState("");
  const [chosenMethod, setChosenMethod] = useState<PaymentMethodKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const detected = extractReceiptUrlFromInput(receiptInput);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError(null);
    startTransition(async () => {
      try {
        const r = await submitManualReceipt({ manualOrderId: orderId, receiptInput: receiptInput.trim(), chosenMethod: chosenMethod ?? undefined });
        if (!r.ok) { setError(r.error); return; }
        setOpen(false); setReceiptInput(""); router.refresh();
      } catch (cause) { setError(cause instanceof Error ? cause.message : "Couldn't verify the receipt."); }
    });
  }

  return (
    <>
      <Button size="sm" onClick={() => { setError(null); setOpen(true); }}><IconCreditCard className="size-4" /> Continue payment</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Continue payment</DialogTitle>
            <DialogDescription>Manual order {reference} · {formatPrice(totalAmountEtb)}. Transfer this amount or more; any extra is treated as a tip.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <PaymentGuide />
            <form onSubmit={submit} className="space-y-3">
              <PaymentMethodPicker chosen={chosenMethod} onChosenChange={setChosenMethod} detected={detected?.provider ?? null} disabled={busy} />
              <label htmlFor={`manual-receipt-${orderId}`} className="text-xs font-medium text-muted-foreground">Paste the payment message or receipt URL</label>
              <textarea id={`manual-receipt-${orderId}`} value={receiptInput} onChange={(e) => setReceiptInput(e.target.value)} rows={4} disabled={busy} required className="flex min-h-24 w-full resize-y rounded-lg border border-input bg-background px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50" placeholder="Paste your Telebirr, COOPay Ebirr, or Kaafi Ebirr receipt URL or the message containing it." />
              {detected ? <p className="text-xs text-primary">Detected: {receiptProviderLabel(detected.provider)}</p> : null}
              {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
              <DialogFooter><Button type="submit" disabled={busy || !receiptInput.trim()}>{busy ? "Verifying…" : "Verify payment"}</Button></DialogFooter>
            </form>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
