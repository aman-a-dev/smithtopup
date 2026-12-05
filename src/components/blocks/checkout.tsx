"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  IconAlertTriangle,
  IconCircleCheck,
  IconCopy,
  IconReceipt,
  IconShieldCheck,
} from "@tabler/icons-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Separator } from "@/components/ui/separator";
import { toast } from "@/components/ui/toast";
import { placeOrderWithVerifiedPayment } from "@/actions/user";
import { PAYMENTNAME, PAYMENTNUMBER } from "@/lib/constants";
import { formatPrice, type Serialized } from "@/lib/utils";
import type { ProductModel } from "@/generated/prisma/models";
import type { VerifiedPlayer } from "./verification-form";

type Product = Serialized<ProductModel>;

interface CheckoutProps {
  product: Product;
  verified: VerifiedPlayer;
  onSuccess: (result: { orderId: string; reference: string; warning?: boolean }) => void;
}

export function Checkout({ product, verified, onSuccess }: CheckoutProps) {
  const [receiptInput, setReceiptInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | undefined>(undefined);
  const [isPending, startTransition] = useTransition();

  const total = Number(product.sellPriceEtb) * verified.quantity;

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

    if (!receiptInput.trim()) {
      setError("Please paste a receipt URL or reference.");
      return;
    }

    startTransition(async () => {
      // Loading toast — receipt verification can take up to ~30s.
      const loadingToastId = toast.add({
        type: "loading",
        title: "Verifying receipt",
        description: "This can take up to 30 seconds — please don't close the drawer.",
        timeout: 0,
      });

      try {
        const result = await placeOrderWithVerifiedPayment({
          productId: product.id,
          quantity: verified.quantity,
          requirements: verified.requirements,
          receiptInput: receiptInput.trim(),
          playerName: verified.player.name,
          playerRegion: verified.player.region ?? undefined,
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

  return (
    <form onSubmit={handleSubmit} className="space-y-4 px-4 pb-2">
      {/* ── Player confirmation ── */}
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

      {/* ── Payment instructions ── */}
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">Transfer exactly</p>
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
        <p className="text-xs text-muted-foreground">{PAYMENTNAME}</p>
      </div>

      <div className="overflow-hidden rounded-lg border bg-muted">
        {/* Guide GIF — place file at public/pay.gif */}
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

      {/* ── Receipt ── */}
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">
          Paste receipt URL or reference
        </label>
        <Input
          placeholder="https://transactioninfo.ethiotelecom.et/receipt/… or DJ89JLJOR9"
          value={receiptInput}
          onChange={(e) => setReceiptInput(e.target.value)}
          disabled={isPending}
        />
        <p className="text-[11px] text-muted-foreground">
          Paste the Telebirr receipt URL from your SMS, or just the
          transaction number (8–14 letters/digits).
        </p>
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

      <Button type="submit" disabled={isPending} className="w-full">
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
        Verified via Telebirr
      </p>
    </form>
  );
}

// ─────────────────────────────────────────────
// Success state (shown inside the same drawer)
// ─────────────────────────────────────────────

export function CheckoutSuccess({
  reference,
  warning,
  onClose,
}: {
  reference: string;
  warning?: boolean;
  onClose: () => void;
}) {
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
      {warning ? (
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