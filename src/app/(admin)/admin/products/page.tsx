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
import { RelationDialog } from "@/components/admin/relation-dialog";
import { BooleanBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import {
  Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle,
} from "@/components/ui/empty";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  IconEye, IconFilterOff, IconPencil, IconRefresh, IconSearch,
} from "@tabler/icons-react";
import { cn, formatPrice } from "@/lib/utils";

function formatUsd(value: number | null) {
  return value === null ? "—" : `$${Number(value).toFixed(6)}`;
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
  const [selectedProduct, setSelectedProduct] = useState<AdminProduct | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<AdminProduct | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getCatalogFilterOptions().then((o) => { if (!cancelled) setFilterOptions(o); }).catch(() => { });
    return () => { cancelled = true; };
  }, []);

  const load = useCallback(async (params: { query: string; bigCategoryId: string; categoryId: string }) => {
    setLoading(true); setError(null);
    try {
      const result = await getAllProducts({
        query: params.query || undefined,
        bigCategoryId: params.bigCategoryId || undefined,
        categoryId: params.categoryId || undefined,
      });
      setProducts(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load products.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load({ query: activeSearch, bigCategoryId, categoryId }); }, [load, activeSearch, bigCategoryId, categoryId]);

  const onSubmit = (e: React.FormEvent) => { e.preventDefault(); setActiveSearch(searchInput.trim()); };
  const clearFilters = () => {
    setSearchInput(""); setActiveSearch(""); setBigCategoryId(""); setCategoryId("");
  };
  const hasActiveFilters = activeSearch.length > 0 || bigCategoryId.length > 0 || categoryId.length > 0;
  const visibleCategories = useMemo(
    () => bigCategoryId ? filterOptions.categories.filter((c) => c.bigCategoryId === bigCategoryId) : filterOptions.categories,
    [filterOptions.categories, bigCategoryId],
  );

  const handleToggleActive = async (product: AdminProduct) => {
    if (togglingId) return;
    setTogglingId(product.id);
    const next = !product.isActive;
    try {
      const result = await updateProduct({ id: product.id, isActive: next });
      if (!result.ok) { toast.add({ title: "Couldn't update", description: result.error, type: "error" }); return; }
      toast.add({ title: next ? "Activated" : "Deactivated", description: product.name, type: "success" });
      setProducts((prev) => prev?.map((p) => p.id === product.id ? { ...p, isActive: next } : p) ?? null);
    } catch (err) {
      toast.add({ title: "Couldn't update", description: err instanceof Error ? err.message : "Error", type: "error" });
    } finally { setTogglingId(null); }
  };

  const handleProductSaved = (updated: AdminProduct) => {
    setProducts((prev) => prev?.map((p) => p.id === updated.id ? updated : p) ?? null);
  };

  return (
    <div className="space-y-6 mx-5 my-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl font-extrabold sm:text-2xl">Products</h1>
          <p className="text-sm text-muted-foreground">
            Every product with all scalar fields. Edit sell price inline or open details.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load({ query: activeSearch, bigCategoryId, categoryId })} disabled={loading}>
          <IconRefresh className="size-4" /> Refresh
        </Button>
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-2 lg:flex-row">
        <div className="relative flex-1">
          <IconSearch className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={searchInput} onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search product, category, or big category" className="pl-9" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={bigCategoryId}
            onChange={(e) => { setBigCategoryId(e.target.value); setCategoryId(""); }}
            className="h-9 rounded-md border border-input bg-background px-2 text-sm">
            <option value="">All big categories</option>
            {filterOptions.bigCategories.map((bc) => <option key={bc.id} value={bc.id}>{bc.name}</option>)}
          </select>
          <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-2 text-sm">
            <option value="">All categories</option>
            {visibleCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {hasActiveFilters ? (
            <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
              <IconFilterOff className="size-4" /> Clear
            </Button>
          ) : null}
          <Button type="submit" disabled={loading}>Search</Button>
        </div>
      </form>

      {loading && (
        <div className="space-y-3">
          <Skeleton className="h-10 w-full" />
          {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
        </div>
      )}

      {!loading && error && (
        <Empty>
          <EmptyHeader><EmptyTitle>Couldn&apos;t load products</EmptyTitle><EmptyDescription>{error}</EmptyDescription></EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => void load({ query: activeSearch, bigCategoryId, categoryId })}>
              <IconRefresh className="size-4" /> Retry
            </Button>
          </EmptyContent>
        </Empty>
      )}

      {!loading && !error && products && products.length === 0 && (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No products found</EmptyTitle>
            <EmptyDescription>{hasActiveFilters ? "Try clearing the filters." : "The catalog sync hasn't populated products yet."}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      {!loading && !error && products && products.length > 0 && (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>id</TableHead>
                <TableHead>name</TableHead>
                <TableHead>categoryId</TableHead>
                <TableHead>providerItemId</TableHead>
                <TableHead>productType</TableHead>
                <TableHead className="text-right">providerPriceUsd</TableHead>
                <TableHead className="text-right">sellPriceEtb</TableHead>
                <TableHead>isActive</TableHead>
                <TableHead>inStock</TableHead>
                <TableHead className="text-right">sortOrder</TableHead>
                <TableHead>lastSyncedAt</TableHead>
                <TableHead className="text-right">Counts</TableHead>
                <TableHead className="w-24 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-mono text-[10px] text-muted-foreground">{p.id.slice(-8)}</TableCell>
                  <TableCell className="max-w-48 truncate font-medium">{p.name}</TableCell>
                  <TableCell className="font-mono text-[10px] text-muted-foreground">{p.category.id.slice(-8)}</TableCell>
                  <TableCell className="font-mono text-xs">{p.providerItemId ?? "local"}</TableCell>
                  <TableCell className="text-xs">{p.productType === "TOPUP" ? "Top-up" : "Voucher"}</TableCell>
                  <TableCell className="text-right tabular-nums text-xs">{formatUsd(p.providerPriceUsd)}</TableCell>
                  <TableCell className="text-right tabular-nums text-xs">
                    <button type="button" className="group inline-flex items-center gap-1 hover:text-primary"
                      onClick={() => { setEditingProduct(p); setEditOpen(true); }}>
                      {formatPrice(p.sellPriceEtb)} <IconPencil className="size-3 opacity-40 group-hover:opacity-100" />
                    </button>
                  </TableCell>
                  <TableCell>
                    <button type="button" onClick={() => void handleToggleActive(p)} disabled={togglingId === p.id}
                      className={cn("inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium disabled:opacity-60",
                        p.isActive ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                      {togglingId === p.id ? <Spinner className="size-3" /> : null}
                      {p.isActive ? "Active" : "Inactive"}
                    </button>
                  </TableCell>
                  <TableCell><BooleanBadge active={p.inStock} label={p.inStock ? "In stock" : "Out"} /></TableCell>
                  <TableCell className="text-right tabular-nums text-xs">{p.sortOrder}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                    {p.lastSyncedAt ? new Date(p.lastSyncedAt).toLocaleDateString() : "Never"}
                  </TableCell>
                  <TableCell className="text-right text-[10px] text-muted-foreground">
                    {p._count.orderItems} ord · {p._count.favourites} fav · {p._count.priceHistory} hist
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon-sm"
                      onClick={() => { setSelectedProduct(p); setDetailsOpen(true); }}
                      aria-label={`View ${p.name}`}>
                      <IconEye className="size-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <ProductDetailsDialog product={selectedProduct} open={detailsOpen} onOpenChange={setDetailsOpen} />
      <ProductEditDialog product={editingProduct} open={editOpen}
        onOpenChange={(next) => { setEditOpen(next); if (!next) setEditingProduct(null); }}
        onSaved={handleProductSaved} />
    </div>
  );
}