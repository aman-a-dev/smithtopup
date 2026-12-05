"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getAllProducts,
  getCatalogFilterOptions,
  updateProduct,
  type AdminProduct,
  type CatalogFilterOption,
} from "@/actions/admin";
import { ProductDetailsDialog } from "@/components/admin/product-details-dialog";
import { ProductEditDialog } from "@/components/admin/product-edit-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  IconFilterOff,
  IconRefresh,
  IconSearch,
  IconEye,
  IconPencil,
} from "@tabler/icons-react";
import { cn, formatPrice } from "@/lib/utils";

function formatUsd(value: number | null): string {
  if (value === null) return "—";
  return `$${value.toFixed(6)}`;
}

function Badge({
  active,
  children,
}: {
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium",
        active
          ? "bg-primary text-primary-foreground"
          : "bg-muted text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}

export default function AdminProductsPage() {
  const [products, setProducts] = useState<AdminProduct[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [activeSearch, setActiveSearch] = useState("");

  const [bigCategoryId, setBigCategoryId] = useState("");
  const [categoryId, setCategoryId] = useState("");

  const [filterOptions, setFilterOptions] = useState<{
    bigCategories: CatalogFilterOption[];
    categories: CatalogFilterOption[];
  }>({ bigCategories: [], categories: [] });

  const [selectedProduct, setSelectedProduct] = useState<AdminProduct | null>(
    null,
  );
  const [detailsOpen, setDetailsOpen] = useState(false);

  // Edit dialog + in-flight toggle tracking
  const [editingProduct, setEditingProduct] = useState<AdminProduct | null>(
    null,
  );
  const [editOpen, setEditOpen] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // ── load filter options once ──────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    void getCatalogFilterOptions()
      .then((opts) => {
        if (!cancelled) setFilterOptions(opts);
      })
      .catch(() => {
        /* non-critical — filters stay empty */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // ── load products ─────────────────────────────────────────────────────
  const load = useCallback(
    async (params: {
      query: string;
      bigCategoryId: string;
      categoryId: string;
    }) => {
      setLoading(true);
      setError(null);
      try {
        const result = await getAllProducts({
          query: params.query || undefined,
          bigCategoryId: params.bigCategoryId || undefined,
          categoryId: params.categoryId || undefined,
        });
        setProducts(result);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load products.",
        );
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void load({ query: activeSearch, bigCategoryId, categoryId });
  }, [load, activeSearch, bigCategoryId, categoryId]);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveSearch(searchInput.trim());
  };

  const clearFilters = () => {
    setSearchInput("");
    setActiveSearch("");
    setBigCategoryId("");
    setCategoryId("");
  };

  const hasActiveFilters =
    activeSearch.length > 0 || bigCategoryId.length > 0 || categoryId.length > 0;

  const visibleCategories = useMemo(() => {
    if (!bigCategoryId) return filterOptions.categories;
    return filterOptions.categories.filter(
      (c) => c.bigCategoryId === bigCategoryId,
    );
  }, [filterOptions.categories, bigCategoryId]);

  // ── isActive toggle ───────────────────────────────────────────────────
  const handleToggleActive = async (product: AdminProduct) => {
    if (togglingId) return; // one at a time — prevents races
    setTogglingId(product.id);
    const next = !product.isActive;

    try {
      const result = await updateProduct({
        id: product.id,
        isActive: next,
      });

      if (!result.ok) {
        toast.add({
          title: "Couldn't update product",
          description: result.error,
          type: "error",
        });
        return;
      }

      toast.add({
        title: next ? "Product activated" : "Product deactivated",
        description: product.name,
        type: "success",
      });

      setProducts(
        (prev) =>
          prev?.map((p) =>
            p.id === product.id ? { ...p, isActive: next } : p,
          ) ?? null,
      );
    } catch (err) {
      toast.add({
        title: "Couldn't update product",
        description:
          err instanceof Error ? err.message : "Something went wrong.",
        type: "error",
      });
    } finally {
      setTogglingId(null);
    }
  };

  // ── merge sell-price edits back into the list ─────────────────────────
  const handleProductSaved = (updated: AdminProduct) => {
    setProducts(
      (prev) =>
        prev?.map((p) => (p.id === updated.id ? updated : p)) ?? null,
    );
  };

  // ── render ────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6 mx-5 my-3">
      {/* header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-semibold">Products</h1>
          <p className="text-sm text-muted-foreground">
            Browse the catalog hierarchy — Big Category → Category → Product.
            Edit sell prices and toggle availability inline.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            void load({ query: activeSearch, bigCategoryId, categoryId })
          }
          disabled={loading}
        >
          <IconRefresh className="size-4" />
          Refresh
        </Button>
      </div>

      {/* search + filters */}
      <form onSubmit={onSubmit} className="flex flex-col gap-2 lg:flex-row">
        <div className="relative flex-1">
          <IconSearch className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by product, category, or big category"
            className="pl-9"
            aria-label="Search products"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={bigCategoryId}
            onChange={(e) => {
              setBigCategoryId(e.target.value);
              setCategoryId("");
            }}
            className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
            aria-label="Filter by big category"
          >
            <option value="">All big categories</option>
            {filterOptions.bigCategories.map((bc) => (
              <option key={bc.id} value={bc.id}>
                {bc.name}
              </option>
            ))}
          </select>

          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
            aria-label="Filter by category"
          >
            <option value="">All categories</option>
            {visibleCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          {hasActiveFilters ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clearFilters}
            >
              <IconFilterOff className="size-4" />
              Clear
            </Button>
          ) : null}

          <Button type="submit" disabled={loading}>
            Search
          </Button>
        </div>
      </form>

      {/* loading */}
      {loading && (
        <div className="space-y-3">
          <Skeleton className="h-10 w-full" />
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      )}

      {/* error */}
      {!loading && error && (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Couldn&apos;t load products</EmptyTitle>
            <EmptyDescription>{error}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              variant="outline"
              onClick={() =>
                void load({ query: activeSearch, bigCategoryId, categoryId })
              }
            >
              <IconRefresh className="size-4" />
              Retry
            </Button>
          </EmptyContent>
        </Empty>
      )}

      {/* empty */}
      {!loading && !error && products && products.length === 0 && (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No products found</EmptyTitle>
            <EmptyDescription>
              {hasActiveFilters
                ? "Try loosening or clearing the filters."
                : "The catalog sync hasn't populated any products yet."}
            </EmptyDescription>
          </EmptyHeader>
          {hasActiveFilters ? (
            <EmptyContent>
              <Button variant="outline" onClick={clearFilters}>
                <IconFilterOff className="size-4" />
                Clear filters
              </Button>
            </EmptyContent>
          ) : null}
        </Empty>
      )}

      {!loading && !error && products && products.length > 0 && (
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Provider</TableHead>
                  <TableHead className="text-right">Sell price</TableHead>
                  <TableHead>Stock</TableHead>
                  <TableHead>Active</TableHead>
                  <TableHead className="text-right">Orders</TableHead>
                  <TableHead className="text-right">Favourites</TableHead>
                  <TableHead className="text-right">History</TableHead>
                  <TableHead>Price synced</TableHead>
                  <TableHead>Catalog synced</TableHead>
                  <TableHead className="w-16 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.map((product) => (
                  <TableRow key={product.id}>
                    <TableCell>
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate font-medium">{product.name}</span>
                        <span className="truncate text-xs text-muted-foreground">
                          {product.category.bigCategory.icon ?? "📦"}{" "}
                          {product.category.bigCategory.name} / {product.category.name}
                        </span>
                        <span className="truncate text-[10px] text-muted-foreground">
                          {product.description
                            ? product.description
                            : `ID: ${product.providerItemId ?? "local"}`}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="text-xs uppercase tracking-wide text-muted-foreground">
                        {product.productType === "TOPUP" ? "Top-up" : "Voucher"}
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-sm">
                      {formatUsd(product.providerPriceUsd)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-sm font-medium">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProduct(product);
                          setEditOpen(true);
                        }}
                        className="group inline-flex items-center gap-1.5 rounded-md px-1 py-0.5 transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                        aria-label={`Edit sell price for ${product.name}`}
                      >
                        {formatPrice(product.sellPriceEtb)}
                        <IconPencil className="size-3.5 opacity-40 transition-opacity group-hover:opacity-100" />
                      </button>
                    </TableCell>
                    <TableCell>
                      <Badge active={product.inStock}>
                        {product.inStock ? "In stock" : "Out"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(product)}
                        disabled={togglingId === product.id}
                        aria-pressed={product.isActive}
                        aria-label={
                          product.isActive
                            ? `Deactivate ${product.name}`
                            : `Activate ${product.name}`
                        }
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-60",
                          product.isActive
                            ? "bg-primary text-primary-foreground hover:bg-primary/90"
                            : "bg-muted text-muted-foreground hover:bg-muted/80",
                        )}
                      >
                        {togglingId === product.id ? <Spinner className="size-3" /> : null}
                        {product.isActive ? "Active" : "Inactive"}
                      </button>
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {product._count.orderItems}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {product._count.favourites}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {product._count.priceHistory}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {product.priceUpdatedAt
                        ? new Date(product.priceUpdatedAt).toLocaleDateString()
                        : "Never"}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {product.lastSyncedAt
                        ? new Date(product.lastSyncedAt).toLocaleDateString()
                        : "Never"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => {
                          setSelectedProduct(product);
                          setDetailsOpen(true);
                        }}
                        aria-label={`View details for ${product.name}`}
                      >
                        <IconEye className="size-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>

      )}

      <ProductDetailsDialog
        product={selectedProduct}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
      />

      <ProductEditDialog
        product={editingProduct}
        open={editOpen}
        onOpenChange={(next) => {
          setEditOpen(next);
          if (!next) setEditingProduct(null);
        }}
        onSaved={handleProductSaved}
      />
    </div>
  );
}