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

function formatUsd(value: number | null): string {
  if (value === null) return "—";
  return `$${Number(value).toFixed(6)}`;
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

        <div className="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
          {/* Pricing */}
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
              <span className="text-xs text-muted-foreground">
                Price updated
              </span>
              <span className="inline-flex items-center gap-1 font-medium">
                <IconClock className="size-3.5" />
                {product.priceUpdatedAt
                  ? new Date(product.priceUpdatedAt).toLocaleString()
                  : "—"}
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">Type</span>
              <span className="inline-flex items-center gap-1 font-medium">
                <IconTag className="size-3.5" />
                {product.productType === "TOPUP" ? "Top-up" : "Voucher"}
              </span>
            </div>
          </div>

          {/* Identity */}
          <div className="grid grid-cols-2 gap-3 rounded-xl border bg-muted/30 p-3 text-sm">
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">
                Provider item ID
              </span>
              <span className="font-mono text-xs">
                {product.providerItemId ?? "local"}
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">Sort order</span>
              <span className="font-medium tabular-nums">
                {product.sortOrder}
              </span>
            </div>
            <div className="col-span-2 flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">
                Internal product ID
              </span>
              <span className="truncate font-mono text-xs">{product.id}</span>
            </div>
          </div>

          {/* Status row */}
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

          {/* Counts */}
          <div className="grid grid-cols-3 gap-2 rounded-xl border bg-muted/30 p-3 text-sm">
            <div className="flex flex-col items-center gap-0.5">
              <IconPackage className="size-4 text-muted-foreground" />
              <span className="text-lg font-semibold tabular-nums">
                {product._count.orderItems}
              </span>
              <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                Orders
              </span>
            </div>
            <div className="flex flex-col items-center gap-0.5">
              <IconTag className="size-4 text-muted-foreground" />
              <span className="text-lg font-semibold tabular-nums">
                {product._count.favourites}
              </span>
              <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                Favourites
              </span>
            </div>
            <div className="flex flex-col items-center gap-0.5">
              <IconClock className="size-4 text-muted-foreground" />
              <span className="text-lg font-semibold tabular-nums">
                {product._count.priceHistory}
              </span>
              <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                Price entries
              </span>
            </div>
          </div>

          {/* Description */}
          {product.description ? (
            <div className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                Description
              </span>
              <p className="text-sm leading-relaxed whitespace-pre-wrap">
                {product.description}
              </p>
            </div>
          ) : null}

          {/* Raw provider response */}
          {product.providerResponse ? (
            <details className="rounded-xl border bg-muted/30">
              <summary className="cursor-pointer p-3 text-xs font-medium text-muted-foreground select-none">
                Raw provider response
              </summary>
              <pre className="max-h-64 overflow-auto p-3 text-[10px] leading-relaxed whitespace-pre-wrap">
                {JSON.stringify(product.providerResponse, null, 2)}
              </pre>
            </details>
          ) : null}

          {/* Timeline */}
          <div className="space-y-1 rounded-xl border bg-muted/30 p-3 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Created</span>
              <span>{new Date(product.createdAt).toLocaleString()}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Updated</span>
              <span>{new Date(product.updatedAt).toLocaleString()}</span>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}