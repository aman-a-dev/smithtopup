"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  IconAlertTriangle,
  IconCircleCheck,
  IconCopy,
  IconLink,
  IconReceipt,
  IconShieldCheck,
  IconTicket,
} from "@tabler/icons-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { PaymentGuide } from "@/components/blocks/payment-guide";
import { Button, buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Separator } from "@/components/ui/separator";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import {
  createPendingOrder,
  submitReceiptAndFulfill,
  type DeliveredVoucher,
} from "@/actions/user";
import { CHECKOUT_TERMS, PAYMENTNAME, PAYMENTNUMBER } from "@/lib/constants";
import { extractReceiptUrlFromInput, receiptProviderLabel } from "@/lib/receipt-url";
import { formatPrice, type Serialized } from "@/lib/utils";
import type { ProductModel } from "@/generated/prisma/models";
import type { VerifiedPlayer } from "./verification-form";

type Product = Serialized<ProductModel>;

type PendingOrder = {
  orderId: string;
  reference: string;
  totalAmountEtb: string;
};

interface CheckoutProps {
  product: Product;
  verified: VerifiedPlayer;
  onSuccess: (result: {
    orderId: string;
    reference: string;
    warning?: boolean;
    vouchers?: DeliveredVoucher[];
  }) => void;
}

export function Checkout({ product, verified, onSuccess }: CheckoutProps) {
  const isVoucher = product.productType === "VOUCHER";

  // ── Pending order creation (once per mount) ──
  const [pendingOrder, setPendingOrder] = useState<PendingOrder | null>(null);
  const [creating, setCreating] = useState(true);
  const [createError, setCreateError] = useState<string | null>(null);
  const createdRef = useRef(false);

  const createOrder = useCallback(async () => {
    setCreating(true);
    setCreateError(null);
    try {
      const result = await createPendingOrder({
        productId: product.id,
        quantity: verified.quantity,
        requirements: verified.requirements,
        playerName:
          product.productType === "TOPUP"
            ? verified.player.name
            : undefined,
        playerRegion:
          product.productType === "TOPUP"
            ? verified.player.region ?? undefined
            : undefined,
      });
      if (result.ok) setPendingOrder(result);
      else setCreateError(result.error);
    } catch {
      setCreateError("Couldn't create order. Please try again.");
    } finally {
      setCreating(false);
    }
  }, [product.id, product.productType, verified]);

  useEffect(() => {
    if (createdRef.current) return;
    createdRef.current = true;
    createOrder();
  }, [createOrder]);

  function retryCreate() {
    createdRef.current = false;
    createOrder();
  }

  // ── Receipt input ──
  const [receiptInput, setReceiptInput] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | undefined>(undefined);
  const [isPending, startTransition] = useTransition();
  const [termsDialogOpen, setTermsDialogOpen] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);

  const detectedReceipt = extractReceiptUrlFromInput(receiptInput);

  const total = pendingOrder ? Number(pendingOrder.totalAmountEtb) : 0;

  function copyToClipboard(value: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(value).then(
        () => toast.add({ type: "success", title: "Copied" }),
        () => toast.add({ type: "error", title: "Couldn't copy" }),
      );
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setErrorCode(undefined);
    if (!pendingOrder) {
      setError("Order is not ready yet. Please wait.");
      return;
    }
    if (!receiptInput.trim()) {
      setError("Paste a receipt URL or a message containing the receipt URL.");
      return;
    }
    setTermsAccepted(false);
    setTermsDialogOpen(true);
  }

  function confirmTermsAndSubmit() {
    if (!termsAccepted || !pendingOrder) return;
    setTermsDialogOpen(false);
    startTransition(async () => {
      const loadingToastId = toast.add({
        type: "loading",
        title: "Verifying receipt",
        description: "This can take up to 30 seconds — please don't close the drawer.",
        timeout: 0,
      });
      try {
        const result = await submitReceiptAndFulfill({
          orderId: pendingOrder.orderId,
          receiptInput: receiptInput.trim(),
        });
        if (!result.ok) {
          const isPendingResult = result.code === "PENDING";
          setError(result.error);
          setErrorCode(result.code);
          toast.add({
            type: isPendingResult ? "warning" : "error",
            title: isPendingResult ? "Still verifying" : "Couldn't place order",
            description: result.error,
          });
          return;
        }
        toast.add({
          type: "success",
          title: "Order placed",
          description: `Reference ${result.reference.slice(-8).toUpperCase()}`,
        });
        onSuccess({
          orderId: result.orderId,
          reference: result.reference,
          warning: result.warning === "REVIEW",
          vouchers: result.vouchers,
        });
      } catch {
        setError("Something went wrong. Please try again.");
        setErrorCode(undefined);
        toast.add({
          type: "error",
          title: "Something went wrong",
          description: "Please check your connection and retry.",
        });
      } finally {
        toast.close(loadingToastId);
      }
    });
  }

  const isPendingError = errorCode === "PENDING";

  if (creating) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 px-4 py-12">
        <Spinner className="size-6 text-primary" />
        <p className="text-sm text-muted-foreground">Creating your order…</p>
      </div>
    );
  }

  if (createError || !pendingOrder) {
    return (
      <div className="space-y-4 px-4 pb-2">
        <Alert variant="destructive">
          <IconAlertTriangle />
          <AlertTitle>Couldn&apos;t start checkout</AlertTitle>
          <AlertDescription>
            {createError ?? "Order not available."}
          </AlertDescription>
        </Alert>
        <Button type="button" onClick={retryCreate} className="w-full">
          Try again
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 px-4 pb-2">
      {/* ── Order reference ── */}
      <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2 text-xs">
        <span className="text-muted-foreground">Order</span>
        <span className="font-mono font-medium">{pendingOrder.reference}</span>
      </div>

      {/* ── Player / Voucher confirmation ── */}
      {isVoucher ? (
        <div className="rounded-lg border bg-muted/30 p-3 text-sm">
          <div className="flex items-center gap-2">
            <IconTicket className="size-4 text-primary" />
            <span className="font-medium">Digital voucher</span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {product.name} × {verified.quantity}
          </p>
          <p className="text-xs text-muted-foreground">
            Your code will be delivered after payment.
          </p>
        </div>
      ) : (
        <div className="rounded-lg border bg-muted/30 p-3 text-sm">
          <div className="flex items-center gap-2">
            <IconCircleCheck className="size-4 text-emerald-600 dark:text-emerald-400" />
            <span className="font-medium">Player verified</span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {verified.player.name}
            {verified.player.region ? ` · ${verified.player.region}` : ""}
          </p>
          <p className="text-xs text-muted-foreground">
            {product.name} × {verified.quantity}
          </p>
        </div>
      )}

      {/* ── Payment instructions ── */}
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">Transfer this amount or more (an extra amount is treated as a tip).</p>
        <p className="text-2xl font-semibold tabular-nums">
          {formatPrice(total)}
        </p>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs text-muted-foreground">To</label>
        <div className="flex items-center gap-2 rounded-lg border bg-background px-3 py-2 text-sm">
          <span className="flex-1 font-mono">{PAYMENTNUMBER}</span>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            onClick={() => copyToClipboard(PAYMENTNUMBER)}
            aria-label="Copy payment number"
          >
            <IconCopy className="size-4" />
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">Receiver name: {PAYMENTNAME.join(" or ")}</p>
      </div>
      <PaymentGuide />

      <div className="overflow-hidden rounded-lg border bg-muted">
        <Image
          src="/pay.gif"
          alt="How to pay"
          width={400}
          height={300}
          unoptimized
          className="h-auto w-full"
        />
      </div>

      <Separator />

      {/* ── Receipt URL or message input ── */}
      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground">
          Receipt URL or payment message
        </label>
        <div className="grid grid-cols-3 gap-2" aria-label="Supported payment providers">
          {[
            { key: "telebirr", name: "Telebirr", icon: "/telebirr.png" },
            { key: "kaafi", name: "Kaafi Ebirr", icon: "/kaafi.png" },
            { key: "coopay", name: "COOPay Ebirr", icon: "/coopay.png" },
          ].map((bank) => (
            <div key={bank.key} className={`flex min-w-0 items-center gap-1.5 rounded-lg border px-2 py-2 text-[10px] ${detectedReceipt?.provider === bank.key ? "border-primary bg-primary/5 text-foreground ring-1 ring-primary/30" : "text-muted-foreground"}`}>
              <Image src={bank.icon} alt="" width={24} height={24} className="size-6 shrink-0 rounded-md object-contain" />
              <span className="truncate">{bank.name}</span>
            </div>
          ))}
        </div>
        <textarea
          value={receiptInput}
          onChange={(e) => setReceiptInput(e.target.value)}
          disabled={isPending}
          rows={4}
          placeholder="Paste a Telebirr, COOPay Ebirr, or Kaafi Ebirr receipt URL—or the full message containing that URL."
          className="flex min-h-24 w-full resize-y rounded-lg border border-input bg-background px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
        />
        {detectedReceipt ? (
          <p className="flex items-center gap-1.5 text-xs font-medium text-primary" role="status">
            <IconLink className="size-3.5" /> Detected: {receiptProviderLabel(detectedReceipt.provider)}
          </p>
        ) : (
          <p className="text-[11px] text-muted-foreground">We&apos;ll extract the receipt URL from your message and detect the provider automatically. Receipt text or a bare transaction number alone isn&apos;t accepted.</p>
        )}
      </div>

      {error ? (
        isPendingError ? (
          <Alert className="border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400">
            <IconAlertTriangle />
            <AlertTitle>Still verifying</AlertTitle>
            <AlertDescription className="text-amber-700/90 dark:text-amber-300/90">
              {error}
            </AlertDescription>
          </Alert>
        ) : (
          <Alert variant="destructive">
            <IconAlertTriangle />
            <AlertTitle>Couldn&apos;t place order</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )
      ) : null}

      <Button
        type="submit"
        disabled={isPending || !receiptInput.trim()}
        className="w-full"
      >
        {isPending ? (
          <>
            <Spinner className="size-4" />
            Verifying &amp; placing order…
          </>
        ) : (
          <>
            <IconReceipt className="size-4" />
            Verify &amp; Place Order
          </>
        )}
      </Button>

      <p className="text-center text-[11px] text-muted-foreground">
        <IconShieldCheck className="mr-1 inline size-3" />
        Verified securely via the detected payment provider
      </p>
      <Dialog open={termsDialogOpen} onOpenChange={(open) => { setTermsDialogOpen(open); if (!open) setTermsAccepted(false); }}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{CHECKOUT_TERMS[0]} / የህግ ማሳሰቢያ</DialogTitle>
            <DialogDescription>Please read and accept all terms before submitting your receipt.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            {CHECKOUT_TERMS.slice(1).map((term, index) => <p key={index}>{term}</p>)}
          </div>
          <label className="flex cursor-pointer items-start gap-3 rounded-md border p-3 text-sm">
            <Checkbox checked={termsAccepted} onCheckedChange={(checked) => setTermsAccepted(checked === true)} />
            <span>{CHECKOUT_TERMS[CHECKOUT_TERMS.length - 1]}</span>
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => { setTermsAccepted(false); setTermsDialogOpen(false); }}>Cancel</Button>
            <Button type="button" disabled={!termsAccepted || isPending} onClick={confirmTermsAndSubmit}>Agree &amp; Verify / Place Order</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  );
}

// ─────────────────────────────────────────────
// Success state
// ─────────────────────────────────────────────

export function CheckoutSuccess({
  reference,
  warning,
  isVoucher,
  vouchers,
  onClose,
}: {
  reference: string;
  warning?: boolean;
  isVoucher?: boolean;
  vouchers?: DeliveredVoucher[];
  onClose: () => void;
}) {
  function copyCode(code: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(code).then(
        () => toast.add({ type: "success", title: "Code copied" }),
        () => toast.add({ type: "error", title: "Couldn't copy" }),
      );
    }
  }

  const hasCodes = (vouchers?.length ?? 0) > 0;

  return (
    <div className="space-y-4 px-4 pb-2 text-center">
      <div className="flex justify-center">
        <div className="flex size-16 items-center justify-center rounded-full bg-emerald-500/10">
          <IconCircleCheck className="size-8 text-emerald-600 dark:text-emerald-400" />
        </div>
      </div>
      <div className="space-y-1">
        <p className="text-base font-semibold">Order submitted</p>
        <p className="text-xs text-muted-foreground">
          Reference{" "}
          <span className="font-mono">{reference.slice(-8).toUpperCase()}</span>
        </p>
      </div>

      {/* Voucher codes */}
      {isVoucher && hasCodes ? (
        <div className="space-y-2 text-left">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Your voucher{vouchers!.length > 1 ? "s" : ""}
          </p>
          {vouchers!.map((v) => (
            <div
              key={v.code}
              className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-mono text-sm font-semibold">
                  {v.code}
                </span>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  onClick={() => copyCode(v.code)}
                  aria-label={`Copy voucher ${v.code}`}
                >
                  <IconCopy className="size-4" />
                </Button>
              </div>
              {v.serialNumber ? (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  SN: {v.serialNumber}
                </p>
              ) : null}
              {v.expiryDate ? (
                <p className="text-[11px] text-muted-foreground">
                  Expires{" "}
                  {new Date(v.expiryDate).toLocaleDateString()}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      ) : isVoucher ? (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
          Your payment was verified. Voucher codes will be delivered to your
          Telegram chat shortly.
        </p>
      ) : warning ? (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
          Your payment was verified. Our team will process the top-up shortly.
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          You&apos;ll receive a notification when it&apos;s delivered.
        </p>
      )}

      <div className="flex flex-col gap-2">
        <Link href="/orders" onClick={onClose} className={buttonVariants()}>
          View orders
        </Link>
        <Button type="button" variant="outline" onClick={onClose}>
          Close
        </Button>
      </div>
    </div>
  );
}
