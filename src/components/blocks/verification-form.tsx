"use client";

import { useEffect, useState, useTransition } from "react";
import {
  IconAlertTriangle,
  IconMinus,
  IconPlus,
  IconShieldCheck,
  IconTicket,
} from "@tabler/icons-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { toast } from "@/components/ui/toast";
import {
  getProductRequirements,
  validatePlayerForProduct,
  type ProductRequirement,
} from "@/actions/user";
import { ConfirmDialog } from "@/components/blocks/confirm-dialog";
import { formatPrice, type Serialized } from "@/lib/utils";
import type { ProductModel } from "@/generated/prisma/models";

type Product = Serialized<ProductModel>;

export interface VerifiedPlayer {
  player: { id: string; name: string; region: string | null };
  quantity: number;
  requirements: Record<string, string>;
}

interface VerificationFormProps {
  product: Product;
  onVerified: (data: VerifiedPlayer) => void;
}

export function VerificationForm({ product, onVerified }: VerificationFormProps) {
  const isVoucher = product.productType === "VOUCHER";

  const [fields, setFields] = useState<ProductRequirement[] | null>(
    isVoucher ? [] : null,
  );
  const [values, setValues] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [pendingVerified, setPendingVerified] = useState<VerifiedPlayer | null>(
    null,
  );

  useEffect(() => {
    if (isVoucher) return;
    let cancelled = false;
    getProductRequirements(product.id)
      .then((data) => {
        if (!cancelled) setFields(data ?? []);
      })
      .catch(() => {
        if (!cancelled) {
          setFields([]);
          setError("Couldn't load this product's fields.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [product.id, isVoucher]);

  const total = Number(product.sellPriceEtb) * quantity;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const missing = (fields ?? [])
      .filter((f) => !values[f.fieldName]?.trim())
      .map((f) => f.placeholder || f.fieldName);

    if (missing.length > 0) {
      setError(`Please fill: ${missing.join(", ")}`);
      return;
    }

    startTransition(async () => {
      const loadingToastId = toast.add({
        type: "loading",
        title: "Verifying player",
        description: "Hang tight — this usually takes a few seconds.",
        timeout: 0,
      });

      try {
        const result = await validatePlayerForProduct({
          productId: product.id,
          requirements: values,
        });

        if (!result.ok) {
          setError(result.error);
          toast.add({
            type: "error",
            title: "Verification failed",
            description: result.error,
          });
          return;
        }

        setPendingVerified({
          player: result.player,
          quantity,
          requirements: values,
        });

        toast.add({
          type: "success",
          title: "Player verified",
          description: `${result.player.name} — confirm to continue.`,
        });
      } catch {
        setError("Something went wrong. Please try again.");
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

  function handleConfirm() {
    if (!pendingVerified) return;
    onVerified(pendingVerified);
    setPendingVerified(null);
  }

  // ─────────────────────────────────────────────
  // Voucher path — no player, no API call
  // ─────────────────────────────────────────────
  if (isVoucher) {
    return (
      <div className="space-y-4 px-4 pb-2">
        <div className="rounded-lg border bg-muted/30 p-3 text-sm">
          <div className="flex items-center gap-2">
            <IconTicket className="size-4 text-primary" />
            <p className="font-medium">{product.name}</p>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {formatPrice(product.sellPriceEtb)} per voucher
          </p>
        </div>

        <div className="rounded-lg border bg-emerald-500/5 p-3 text-xs">
          <p className="font-medium text-foreground">Digital voucher</p>
          <p className="mt-1 text-muted-foreground">
            You&apos;ll receive a voucher code after payment. No player ID is
            required — just pay and collect your code.
          </p>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">
            Quantity
          </label>
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              disabled={quantity <= 1}
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            >
              <IconMinus className="size-4" />
            </Button>
            <span className="flex-1 text-center text-sm font-medium">
              {quantity}
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              disabled={quantity >= 99}
              onClick={() => setQuantity((q) => Math.min(99, q + 1))}
            >
              <IconPlus className="size-4" />
            </Button>
          </div>
        </div>

        <Separator />

        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Total</span>
          <span className="font-semibold tabular-nums">
            {formatPrice(total)}
          </span>
        </div>

        <Button
          type="button"
          className="w-full"
          onClick={() =>
            onVerified({
              player: { id: "", name: "", region: null },
              quantity,
              requirements: {},
            })
          }
        >
          Continue to payment
        </Button>
      </div>
    );
  }

  if (fields === null) {
    return (
      <div className="space-y-3 px-4 py-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="space-y-1.5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-8 w-full rounded-lg" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 px-4 pb-2">
      <div className="rounded-lg border bg-muted/30 p-3 text-sm">
        <p className="font-medium">{product.name}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {formatPrice(product.sellPriceEtb)} per unit
        </p>
      </div>

      <div className="space-y-3">
        {fields.map((field) => {
          const options =
            field.dataType === "SINGLE_SELECT" || field.dataType === "MULTI_SELECT"
              ? (field.selectOptions as string[] | null)
              : null;

          return (
            <div key={field.id} className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                {field.placeholder || field.fieldName}
              </label>
              {options && options.length > 0 ? (
                <select
                  value={values[field.fieldName] ?? ""}
                  onChange={(e) =>
                    setValues((v) => ({
                      ...v,
                      [field.fieldName]: e.target.value,
                    }))
                  }
                  className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  required
                >
                  <option value="">Select…</option>
                  {options.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : (
                <Input
                  type="text"
                  inputMode={field.dataType === "NUMBER" ? "numeric" : "text"}
                  placeholder={field.placeholder ?? field.fieldName}
                  value={values[field.fieldName] ?? ""}
                  onChange={(e) =>
                    setValues((v) => ({
                      ...v,
                      [field.fieldName]: e.target.value,
                    }))
                  }
                  disabled={isPending}
                  required
                />
              )}
            </div>
          );
        })}

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">
            Quantity
          </label>
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              disabled={isPending || quantity <= 1}
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            >
              <IconMinus className="size-4" />
            </Button>
            <span className="flex-1 text-center text-sm font-medium">
              {quantity}
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              disabled={isPending || quantity >= 99}
              onClick={() => setQuantity((q) => Math.min(99, q + 1))}
            >
              <IconPlus className="size-4" />
            </Button>
          </div>
        </div>
      </div>

      <Separator />

      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">Total</span>
        <span className="font-semibold tabular-nums">
          {formatPrice(total)}
        </span>
      </div>

      {error ? (
        <Alert variant="destructive">
          <IconAlertTriangle />
          <AlertTitle>Couldn&apos;t verify player</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Button type="submit" disabled={isPending} className="w-full">
        {isPending ? (
          <>
            <Spinner className="size-4" />
            Verifying player…
          </>
        ) : (
          <>
            <IconShieldCheck className="size-4" />
            Verify &amp; Continue
          </>
        )}
      </Button>

      <ConfirmDialog
        open={pendingVerified !== null}
        onOpenChange={(open) => {
          if (!open) setPendingVerified(null);
        }}
        title="Confirm player"
        description="Make sure this is the account you want to top up."
        confirmLabel="Yes, this is me"
        cancelLabel="Go back"
        onConfirm={handleConfirm}
      >
        {pendingVerified ? (
          <div className="rounded-lg border bg-muted/30 p-3 text-sm">
            <p className="font-medium">{pendingVerified.player.name}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              ID: {pendingVerified.player.id}
              {pendingVerified.player.region
                ? ` · ${pendingVerified.player.region}`
                : ""}
            </p>
          </div>
        ) : null}
      </ConfirmDialog>
    </form>
  );
}