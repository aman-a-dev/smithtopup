"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  IconAlertTriangle, IconCircleCheck, IconCopy, IconMinus, IconPlus, IconReceipt,
} from "@tabler/icons-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { PaymentGuide } from "@/components/blocks/payment-guide";
import { PaymentMethodPicker } from "@/components/blocks/payment-method-picker";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { createPendingManualOrder, submitManualReceipt } from "@/actions/manual";
import { CHECKOUT_TERMS, PAYMENTNAME, PAYMENTNUMBER } from "@/lib/constants";
import type { PaymentMethodKey } from "@/lib/payment-methods";
import { extractReceiptUrlFromInput, receiptProviderLabel } from "@/lib/receipt-url";
import { formatPrice } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

export type ManualProductLike = {
  id: string; name: string; description?: string | null; imageUrl?: string | null;
  priceEtb: number | string; icon?: string | null;
  requiresEmail: boolean; requiresUsername: boolean; requiresPassword: boolean;
};

export function ManualCheckout({ product }: { product: ManualProductLike }) {
  const router = useRouter();
  const unitPrice = Number(product.priceEtb);
  const [quantity, setQuantity] = useState(1);
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState<{ orderId: string; reference: string; totalAmountEtb: string } | null>(null);
  const [receiptInput, setReceiptInput] = useState("");
  const [chosenMethod, setChosenMethod] = useState<PaymentMethodKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [termsOpen, setTermsOpen] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [done, setDone] = useState(false);
  const [isPending, startTransition] = useTransition();

  const detected = extractReceiptUrlFromInput(receiptInput);
  const total = pending ? Number(pending.totalAmountEtb) : unitPrice * quantity;

  function copy(v: string) {
    navigator.clipboard?.writeText(v).then(
      () => toast.add({ type: "success", title: "Copied" }),
      () => toast.add({ type: "error", title: "Couldn't copy" }),
    );
  }

  function startCheckout(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    if (product.requiresEmail && !email.trim()) return setError("Email is required for this product.");
    if (product.requiresUsername && !username.trim()) return setError("Username is required for this product.");
    if (product.requiresPassword && !password.trim()) return setError("Password is required for this product.");
    startTransition(async () => {
      try {
        const r = await createPendingManualOrder({
          manualProductId: product.id, quantity,
          email: product.requiresEmail ? email.trim() : undefined,
          username: product.requiresUsername ? username.trim() : undefined,
          password: product.requiresPassword ? password : undefined,
        });
        if (!r.ok) return setError(r.error);
        setPending(r);
      } catch { setError("Couldn't create order. Please try again."); }
    });
  }

  function submitReceipt(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    if (!pending) return;
    if (!receiptInput.trim()) return setError("Paste a receipt URL or a message containing the receipt URL.");
    setTermsAccepted(false); setTermsOpen(true);
  }

  function confirmAndPay() {
    if (!pending || !termsAccepted) return;
    setTermsOpen(false);
    startTransition(async () => {
      const id = toast.add({ type: "loading", title: "Verifying receipt", description: "This can take up to 30 seconds.", timeout: 0 });
      try {
        const r = await submitManualReceipt({ manualOrderId: pending.orderId, receiptInput: receiptInput.trim(), chosenMethod: chosenMethod ?? undefined });
        if (!r.ok) { setError(r.error); toast.add({ type: "error", title: "Couldn't place order", description: r.error }); return; }
        toast.add({ type: "success", title: "Payment received", description: `Manual order ${r.reference.slice(-8).toUpperCase()} is being prepared.` });
        setDone(true); router.refresh();
      } catch { setError("Something went wrong. Please try again."); }
      finally { toast.close(id); }
    });
  }

  if (done && pending) {
    return (
      <div className="space-y-4 text-center">
        <div className="flex justify-center"><div className="flex size-16 items-center justify-center rounded-full bg-emerald-500/10"><IconCircleCheck className="size-8 text-emerald-600 dark:text-emerald-400" /></div></div>
        <p className="text-base font-semibold">Manual order placed</p>
        <p className="text-xs text-muted-foreground">Reference <span className="font-mono">{pending.reference.slice(-8).toUpperCase()}</span>. We&apos;ll message you in Telegram on every status update.</p>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link href="/orders" className={buttonVariants()}>View orders</Link>
          <Link href="/" className={buttonVariants({ variant: "outline" })}>Back to shop</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        {product.imageUrl ? (
          <Image src={product.imageUrl} alt="" width={72} height={72} className="size-[72px] shrink-0 rounded-xl object-cover" />
        ) : (
          <div className="flex size-[72px] shrink-0 items-center justify-center rounded-xl bg-muted text-3xl">{product.icon || "📦"}</div>
        )}
        <div className="min-w-0">
          <h2 className="truncate font-heading text-lg font-extrabold">{product.name}</h2>
          {product.description ? <p className="line-clamp-3 text-sm text-muted-foreground">{product.description}</p> : null}
          <p className="mt-1 text-sm font-semibold tabular-nums">{formatPrice(unitPrice)} each</p>
        </div>
      </div>

      {!pending ? (
        <form onSubmit={startCheckout} className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">Quantity</label>
            <div className="flex items-center gap-3">
              <Button type="button" size="icon" variant="outline" onClick={() => setQuantity((q) => Math.max(1, q - 1))} disabled={quantity <= 1 || isPending} aria-label="Decrease quantity"><IconMinus className="size-4" /></Button>
              <span className="min-w-10 text-center font-semibold tabular-nums">{quantity}</span>
              <Button type="button" size="icon" variant="outline" onClick={() => setQuantity((q) => Math.min(99, q + 1))} disabled={isPending} aria-label="Increase quantity"><IconPlus className="size-4" /></Button>
              <span className="ml-auto text-sm font-semibold tabular-nums">{formatPrice(unitPrice * quantity)}</span>
            </div>
          </div>
          {product.requiresEmail ? (
            <div className="space-y-1.5"><label htmlFor="m-email" className="text-xs font-medium text-muted-foreground">Email *</label><Input id="m-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" /></div>
          ) : null}
          {product.requiresUsername ? (
            <div className="space-y-1.5"><label htmlFor="m-username" className="text-xs font-medium text-muted-foreground">Username *</label><Input id="m-username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Account username" autoComplete="username" /></div>
          ) : null}
          {product.requiresPassword ? (
            <div className="space-y-1.5"><label htmlFor="m-password" className="text-xs font-medium text-muted-foreground">Password *</label><Input id="m-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Account password" autoComplete="current-password" /><p className="text-[11px] text-muted-foreground">Only used to fulfil this order. Don&apos;t reuse an important password if you can avoid it.</p></div>
          ) : null}
          {error ? <Alert variant="destructive"><IconAlertTriangle /><AlertTitle>Couldn&apos;t continue</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}
          <Button type="submit" disabled={isPending} className="w-full">{isPending ? <><Spinner className="size-4" /> Creating order…</> : "Continue to checkout"}</Button>
        </form>
      ) : (
        <form onSubmit={submitReceipt} className="space-y-4">
          <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2 text-xs"><span className="text-muted-foreground">Order</span><span className="font-mono font-medium">{pending.reference}</span></div>
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Transfer this amount or more (an extra amount is treated as a tip).</p>
            <p className="text-2xl font-semibold tabular-nums">{formatPrice(total)}</p>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs text-muted-foreground">To</label>
            <div className="flex items-center gap-2 rounded-lg border bg-background px-3 py-2 text-sm"><span className="flex-1 font-mono">{PAYMENTNUMBER}</span><Button type="button" size="icon-sm" variant="ghost" onClick={() => copy(PAYMENTNUMBER)} aria-label="Copy payment number"><IconCopy className="size-4" /></Button></div>
            <p className="text-xs text-muted-foreground">Receiver name: {PAYMENTNAME.join(" or ")}</p>
          </div>
          <PaymentGuide />
          <Separator />
          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">Receipt URL or payment message</label>
            <PaymentMethodPicker chosen={chosenMethod} onChosenChange={setChosenMethod} detected={detected?.provider ?? null} disabled={isPending} />
            <textarea value={receiptInput} onChange={(e) => setReceiptInput(e.target.value)} disabled={isPending} rows={4} placeholder="Paste a Telebirr, COOPay Ebirr, or Kaafi Ebirr receipt URL — or the full message containing that URL." className="flex min-h-24 w-full resize-y rounded-lg border border-input bg-background px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50" />
            {detected ? <p className="text-xs font-medium text-primary" role="status">Detected: {receiptProviderLabel(detected.provider)}</p> : <p className="text-[11px] text-muted-foreground">We detect the bank from your receipt automatically — even if it differs from your choice above.</p>}
          </div>
          {error ? <Alert variant="destructive"><IconAlertTriangle /><AlertTitle>Couldn&apos;t place order</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}
          <Button type="submit" disabled={isPending || !receiptInput.trim()} className="w-full"><IconReceipt className="size-4" /> Verify &amp; Place Manual Order</Button>
        </form>
      )}

      <Dialog open={termsOpen} onOpenChange={(o) => { setTermsOpen(o); if (!o) setTermsAccepted(false); }}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader><DialogTitle>{CHECKOUT_TERMS[0]} / የህግ ማሳሰቢያ</DialogTitle><DialogDescription>Please read and accept all terms before submitting your receipt.</DialogDescription></DialogHeader>
          <div className="space-y-3 text-sm">{CHECKOUT_TERMS.slice(1).map((term, i) => <p key={i}>{term}</p>)}</div>
          <label className="flex cursor-pointer items-start gap-3 rounded-md border p-3 text-sm"><Checkbox checked={termsAccepted} onCheckedChange={(c) => setTermsAccepted(c === true)} /><span>{CHECKOUT_TERMS[CHECKOUT_TERMS.length - 1]}</span></label>
          <DialogFooter><Button type="button" variant="outline" onClick={() => setTermsOpen(false)}>Cancel</Button><Button type="button" disabled={!termsAccepted || isPending} onClick={confirmAndPay}>Agree &amp; Pay</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
