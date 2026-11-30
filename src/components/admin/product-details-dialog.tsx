"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AdminProduct } from "@/actions/admin";
import { IconClock, IconPackage, IconTag } from "@tabler/icons-react";
import { formatPrice } from "@/lib/utils";

// ✅ now takes `number | null`, matching the serialized data
function formatUsd(value: number | null): string {
  if (value === null) return "—";
  return `$${value.toFixed(6)}`;
}

function StatusPill({
  active,
  label,
}: {
  active: boolean;
  label: string;
}) {
  return (
    <span
      className={
        active
          ? "rounded-md bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground"
          : "rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground"
      }
    >
      {label}
    </span>
  );
}

export function ProductDetailsDialog({
  product,
  open,
  onOpenChange,
}: {
  product: AdminProduct | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!product) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{product.name}</DialogTitle>
          <DialogDescription>
            {product.category.bigCategory.icon ?? "📦"}{" "}
            {product.category.bigCategory.name} / {product.category.name} /{" "}
            {product.name}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 rounded-xl border bg-muted/30 p-3 text-sm">
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">
                Provider price
              </span>
              <span className="font-medium tabular-nums">
                {formatUsd(product.providerPriceUsd)}
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">Sell price</span>
              <span className="font-medium tabular-nums">
                {formatPrice(product.sellPriceEtb)}
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">Type</span>
              <span className="inline-flex items-center gap-1 font-medium">
                <IconTag className="size-3.5" />
                {product.productType === "TOPUP" ? "Top-up" : "Voucher"}
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">
                Provider item ID
              </span>
              <span className="font-mono text-xs">
                {product.providerItemId ?? "local"}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <StatusPill
              active={product.isActive}
              label={product.isActive ? "Active" : "Inactive"}
            />
            <StatusPill
              active={product.inStock}
              label={product.inStock ? "In stock" : "Out of stock"}
            />
            <span className="ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground">
              <IconClock className="size-3.5" />
              {product.lastSyncedAt
                ? `Synced ${new Date(product.lastSyncedAt).toLocaleDateString()}`
                : "Never synced"}
            </span>
          </div>

          {product.description ? (
            <div className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                Description
              </span>
              <p className="text-sm leading-relaxed text-foreground/80">
                {product.description}
              </p>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <IconPackage className="size-3.5" />
              {product._count.orderItems} order items
            </span>
            <span>{product._count.favourites} favourites</span>
            <span>{product._count.priceHistory} price snapshots</span>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}