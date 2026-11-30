"use client";

import { useEffect, useState } from "react";
import { updateProduct, type AdminProduct } from "@/actions/admin";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";

function formatUsd(value: number | null): string {
  if (value === null) return "—";
  return `$${value.toFixed(6)}`;
}

export function ProductEditDialog({
  product,
  open,
  onOpenChange,
  onSaved,
}: {
  product: AdminProduct | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (updated: AdminProduct) => void;
}) {
  const [sellPrice, setSellPrice] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset the form whenever the dialog opens for a product.
  useEffect(() => {
    if (product && open) {
      setSellPrice(String(product.sellPriceEtb));
      setError(null);
    }
  }, [product, open]);

  if (!product) return null;

  const handleSave = async () => {
    const raw = Number(sellPrice);
    if (!Number.isFinite(raw) || raw <= 0) {
      setError("Enter a positive ETB amount.");
      return;
    }
    // DB column is Decimal(12,2) → round on the client so local state
    // matches what the server actually stored.
    const parsed = Math.round(raw * 100) / 100;

    setSaving(true);
    setError(null);

    try {
      const result = await updateProduct({
        id: product.id,
        sellPriceEtb: parsed,
      });

      if (!result.ok) {
        setError(result.error);
        toast.add({
          title: "Couldn't update price",
          description: result.error,
          type: "error",
        });
        return;
      }

      toast.add({
        title: "Price updated",
        description: `${product.name} now sells for ${parsed.toFixed(2)} ETB.`,
        type: "success",
      });

      onSaved({ ...product, sellPriceEtb: parsed });
      onOpenChange(false);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Couldn't update the price.";
      setError(message);
      toast.add({
        title: "Couldn't update price",
        description: message,
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!saving) onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit sell price</DialogTitle>
          <DialogDescription>
            {product.category.bigCategory.name} / {product.category.name} /{" "}
            {product.name}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <label
            htmlFor="sell-price"
            className="text-sm font-medium text-foreground"
          >
            Sell price (ETB)
          </label>
          <Input
            id="sell-price"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            value={sellPrice}
            onChange={(e) => {
              setSellPrice(e.target.value);
              setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") void handleSave();
            }}
            disabled={saving}
            className="tabular-nums"
            autoFocus
          />
          <p className="text-xs text-muted-foreground">
            Provider cost: {formatUsd(product.providerPriceUsd)}
          </p>
          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button onClick={() => void handleSave()} disabled={saving}>
            {saving ? <Spinner className="size-4" /> : null}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}