"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getCatalogTree,
  updateBigCategory,
  updateCategory,
  updateProduct,
  deleteBigCategory,
  deleteCategory,
  type AdminBigCategory,
  type AdminCategory,
  type AdminProduct,
  type CatalogTreeData,
} from "@/actions/admin";
import { ProductEditDialog } from "@/components/admin/product-edit-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Toggle } from "@/components/ui/toggle";
import { toast } from "@/components/ui/toast";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  IconChevronDown,
  IconChevronRight,
  IconCircle,
  IconCircleCheckFilled,
  IconFilterOff,
  IconPencil,
  IconRefresh,
  IconSearch,
  IconTrash,
} from "@tabler/icons-react";
import { cn, formatPrice } from "@/lib/utils";

// ─────────────────────────────────────────────
// Shared inline editor (text or number)
// ─────────────────────────────────────────────

function InlineEditor({
  value,
  onSave,
  type = "text",
  placeholder,
  maxLength,
  inputClassName,
  disabled,
  ariaLabel,
}: {
  value: string;
  onSave: (next: string) => Promise<void>;
  type?: "text" | "number";
  placeholder?: string;
  maxLength?: number;
  inputClassName?: string;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  const [local, setLocal] = useState(value);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setLocal(value);
  }, [value]);

  const commit = async () => {
    if (saving || disabled) return;
    if (local === value) return;

    setSaving(true);
    try {
      await onSave(local);
    } catch {
      setLocal(value);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="inline-flex items-center gap-1">
      <Input
        ref={inputRef}
        type={type}
        value={local}
        placeholder={placeholder}
        maxLength={maxLength}
        disabled={saving || disabled}
        aria-label={ariaLabel}
        onChange={(e) => setLocal(e.target.value)}
        onBlur={() => void commit()}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            inputRef.current?.blur();
          }
          if (e.key === "Escape") {
            setLocal(value);
            inputRef.current?.blur();
          }
        }}
        className={cn(
          "h-7 text-center text-xs tabular-nums",
          inputClassName,
        )}
      />
      <span className="inline-flex w-3 shrink-0 justify-center">
        {saving ? <Spinner className="size-3" /> : null}
      </span>
    </div>
  );
}

// ─────────────────────────────────────────────
// Toggle pill for isActive
// ─────────────────────────────────────────────

function ActiveToggle({
  isActive,
  saving,
  onToggle,
  entityName,
}: {
  isActive: boolean;
  saving: boolean;
  onToggle: (next: boolean) => void;
  entityName: string;
}) {
  return (
    <Toggle
      pressed={isActive}
      onPressedChange={(next) => {
        if (!saving && next !== isActive) onToggle(next);
      }}
      disabled={saving}
      size="sm"
      variant="outline"
      aria-label={
        isActive ? `Deactivate ${entityName}` : `Activate ${entityName}`
      }
      className="gap-1.5 px-2 text-xs"
    >
      {saving ? (
        <Spinner className="size-3" />
      ) : isActive ? (
        <IconCircleCheckFilled className="size-3" />
      ) : (
        <IconCircle className="size-3" />
      )}
      {isActive ? "Active" : "Inactive"}
    </Toggle>
  );
}

// ─────────────────────────────────────────────
// Main tree
// ─────────────────────────────────────────────

export function CatalogTree() {
  const [data, setData] = useState<CatalogTreeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [activeSearch, setActiveSearch] = useState("");

  const [expandedBCs, setExpandedBCs] = useState<Set<string>>(new Set());
  const [expandedCats, setExpandedCats] = useState<Set<string>>(new Set());

  const [savingIds, setSavingIds] = useState<Set<string>>(new Set());

  const [editingProduct, setEditingProduct] = useState<AdminProduct | null>(
    null,
  );
  const [editOpen, setEditOpen] = useState(false);

  // ── load ──────────────────────────────────────────────────────────────
  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getCatalogTree();
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load catalog.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // ── helpers ───────────────────────────────────────────────────────────
  const markSaving = (id: string, saving: boolean) => {
    setSavingIds((prev) => {
      const next = new Set(prev);
      if (saving) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const sortByOrder = <T extends { sortOrder: number; name: string }>(
    arr: T[],
  ) => [...arr].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));

  // ── BC mutations ──────────────────────────────────────────────────────
  const handleBCPatch = async (
    bc: AdminBigCategory,
    patch: { icon?: string; emojiId?: string; sortOrder?: number; isActive?: boolean },
  ) => {
    markSaving(bc.id, true);
    try {
      const result = await updateBigCategory({ id: bc.id, ...patch });
      if (!result.ok) throw new Error(result.error);

      setData((prev) => {
        if (!prev) return prev;
        const next = prev.bigCategories.map((b) =>
          b.id === bc.id ? { ...b, ...patch } : b,
        );
        return { ...prev, bigCategories: sortByOrder(next) };
      });

      toast.add({
        title: "Big category updated",
        description: bc.name,
        type: "success",
      });
    } catch (err) {
      toast.add({
        title: "Couldn't update",
        description: err instanceof Error ? err.message : "Something went wrong.",
        type: "error",
      });
      throw err;
    } finally {
      markSaving(bc.id, false);
    }
  };

  // ── Category mutations ────────────────────────────────────────────────
  const handleCategoryPatch = async (
    cat: AdminCategory,
    patch: { icon?: string; emojiId?: string; sortOrder?: number; isActive?: boolean },
  ) => {
    markSaving(cat.id, true);
    try {
      const result = await updateCategory({ id: cat.id, ...patch });
      if (!result.ok) throw new Error(result.error);

      setData((prev) => {
        if (!prev) return prev;
        const next = prev.categories.map((c) =>
          c.id === cat.id ? { ...c, ...patch } : c,
        );
        return { ...prev, categories: sortByOrder(next) };
      });

      toast.add({
        title: "Category updated",
        description: cat.name,
        type: "success",
      });
    } catch (err) {
      toast.add({
        title: "Couldn't update",
        description: err instanceof Error ? err.message : "Something went wrong.",
        type: "error",
      });
      throw err;
    } finally {
      markSaving(cat.id, false);
    }
  };

  const handleDelete = async (kind: "category" | "bigCategory", id: string, name: string) => {
    const description = kind === "bigCategory"
      ? `Delete ${name} and all child categories, products, and requirement fields? Products with order history are protected.`
      : `Delete ${name}, its products, and requirement fields? Products with order history are protected.`;
    if (!window.confirm(description)) return;
    markSaving(id, true);
    try {
      const result = kind === "bigCategory" ? await deleteBigCategory({ id }) : await deleteCategory({ id });
      if (!result.ok) throw new Error(result.error);
      toast.add({ title: "Catalog entry deleted", description: name, type: "success" });
      await load();
    } catch (err) {
      toast.add({ title: "Couldn't delete", description: err instanceof Error ? err.message : "Something went wrong.", type: "error" });
    } finally { markSaving(id, false); }
  };

  // ── Product isActive toggle ───────────────────────────────────────────
  const handleProductToggle = async (product: AdminProduct, next: boolean) => {
    markSaving(product.id, true);
    try {
      const result = await updateProduct({ id: product.id, isActive: next });
      if (!result.ok) throw new Error(result.error);

      setData((prev) =>
        prev
          ? {
            ...prev,
            products: prev.products.map((p) =>
              p.id === product.id ? { ...p, isActive: next } : p,
            ),
          }
          : prev,
      );

      toast.add({
        title: next ? "Product activated" : "Product deactivated",
        description: product.name,
        type: "success",
      });
    } catch (err) {
      toast.add({
        title: "Couldn't update product",
        description: err instanceof Error ? err.message : "Something went wrong.",
        type: "error",
      });
    } finally {
      markSaving(product.id, false);
    }
  };

  // ── product edit dialog hook ──────────────────────────────────────────
  const handleProductSaved = (updated: AdminProduct) => {
    setData((prev) =>
      prev
        ? {
          ...prev,
          products: prev.products.map((p) =>
            p.id === updated.id ? updated : p,
          ),
        }
        : prev,
    );
  };

  // ── expand toggles ────────────────────────────────────────────────────
  const toggleBC = (id: string) => {
    setExpandedBCs((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const toggleCat = (id: string) => {
    setExpandedCats((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // ── filtering ─────────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    if (!data) return null;
    const q = activeSearch.trim().toLowerCase();
    if (!q) return data;

    const bcs = data.bigCategories.filter((bc) =>
      bc.name.toLowerCase().includes(q),
    );
    const bcsSet = new Set(bcs.map((b) => b.id));

    const cats = data.categories.filter(
      (c) =>
        bcsSet.has(c.bigCategoryId) || c.name.toLowerCase().includes(q),
    );
    const catsSet = new Set(cats.map((c) => c.id));

    const prods = data.products.filter(
      (p) => catsSet.has(p.category.id) || p.name.toLowerCase().includes(q),
    );

    return {
      bigCategories: bcs.length > 0 ? bcs : data.bigCategories.filter((bc) =>
        cats.some((c) => c.bigCategoryId === bc.id),
      ),
      categories: cats,
      products: prods,
    };
  }, [data, activeSearch]);

  const hasActiveFilters = activeSearch.length > 0;

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveSearch(searchInput.trim());
  };

  const clearFilters = () => {
    setSearchInput("");
    setActiveSearch("");
  };

  // ── render ────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6 mx-5 my-3">
      {/* header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-semibold">Catalog</h1>
          <p className="text-sm text-muted-foreground">
            Edit web/fallback icons, Telegram Premium emoji IDs, sort order,
            and active state. Product controls are available inline too.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void load()}
          disabled={loading}
        >
          <IconRefresh className="size-4" />
          Refresh
        </Button>
      </div>

      {/* search */}
      <form onSubmit={onSubmit} className="flex gap-2">
        <div className="relative flex-1">
          <IconSearch className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search big categories, categories, or products"
            className="pl-9"
            aria-label="Search catalog"
          />
        </div>
        {hasActiveFilters ? (
          <Button type="button" variant="ghost" onClick={clearFilters}>
            <IconFilterOff className="size-4" />
            Clear
          </Button>
        ) : null}
        <Button type="submit" disabled={loading}>
          Search
        </Button>
      </form>

      {/* loading */}
      {loading && (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      )}

      {/* error */}
      {!loading && error && (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Couldn&apos;t load catalog</EmptyTitle>
            <EmptyDescription>{error}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => void load()}>
              <IconRefresh className="size-4" />
              Retry
            </Button>
          </EmptyContent>
        </Empty>
      )}

      {/* empty */}
      {!loading && !error && filtered && filtered.bigCategories.length === 0 && (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Nothing in the catalog</EmptyTitle>
            <EmptyDescription>
              {hasActiveFilters
                ? "No big categories, categories, or products match your search."
                : "Run a catalog sync to populate the tree."}
            </EmptyDescription>
          </EmptyHeader>
          {hasActiveFilters ? (
            <EmptyContent>
              <Button variant="outline" onClick={clearFilters}>
                <IconFilterOff className="size-4" />
                Clear search
              </Button>
            </EmptyContent>
          ) : null}
        </Empty>
      )}

      {/* tree */}
      {!loading && !error && filtered && filtered.bigCategories.length > 0 && (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {filtered.bigCategories.map((bc) => {
            const bcCategories = filtered.categories.filter(
              (c) => c.bigCategoryId === bc.id,
            );
            const isExpanded = expandedBCs.has(bc.id);
            const bcSaving = savingIds.has(bc.id);

            return (
              <li key={bc.id}>
                {/* ── BigCategory row ── */}
                <div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleBC(bc.id)}
                    className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
                    aria-expanded={isExpanded}
                    aria-label={isExpanded ? "Collapse" : "Expand"}
                  >
                    {isExpanded ? (
                      <IconChevronDown className="size-4" />
                    ) : (
                      <IconChevronRight className="size-4" />
                    )}
                  </button>

                  <InlineEditor
                    value={bc.icon ?? ""}
                    onSave={(v) => handleBCPatch(bc, { icon: v })}
                    maxLength={8}
                    placeholder="🎮"
                    inputClassName="w-12"
                    ariaLabel={`Icon for ${bc.name}`}
                    disabled={bcSaving}
                  />
                  <InlineEditor
                    value={bc.emojiId ?? ""}
                    onSave={(v) => handleBCPatch(bc, { emojiId: v })}
                    maxLength={64}
                    placeholder="Premium emoji ID"
                    inputClassName="w-32"
                    ariaLabel={`Telegram Premium emoji ID for ${bc.name}`}
                    disabled={bcSaving}
                  />

                  <span className="min-w-0 flex-1 truncate font-medium">
                    {bc.name}
                    {bc.providerId !== null ? (
                      <span className="ml-2 font-mono text-[10px] text-muted-foreground">
                        #{bc.providerId}
                      </span>
                    ) : null}
                  </span>

                  <span className="hidden text-xs text-muted-foreground sm:inline">
                    {bc._count.categories} cats · {bc.productCount} products
                  </span>

                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    Sort
                    <InlineEditor
                      value={String(bc.sortOrder)}
                      onSave={(v) => {
                        const n = Number(v);
                        if (!Number.isFinite(n) || n < 0) {
                          toast.add({
                            title: "Sort must be a non-negative number",
                            type: "error",
                          });
                          throw new Error("invalid");
                        }
                        return handleBCPatch(bc, { sortOrder: Math.trunc(n) });
                      }}
                      type="number"
                      inputClassName="w-14"
                      ariaLabel={`Sort order for ${bc.name}`}
                      disabled={bcSaving}
                    />
                  </span>

                  <ActiveToggle
                    isActive={bc.isActive}
                    saving={bcSaving}
                    onToggle={(next) => void handleBCPatch(bc, { isActive: next })}
                    entityName={bc.name}
                  />
                  <Button variant="ghost" size="icon-sm" disabled={bcSaving} onClick={() => void handleDelete("bigCategory", bc.id, bc.name)} aria-label={`Delete ${bc.name}`}>
                    <IconTrash className="size-4 text-destructive" />
                  </Button>
                </div>

                {/* ── Categories ── */}
                {isExpanded && (
                  <ul className="space-y-0.5 bg-muted/20 pb-2 pl-6 pr-2">
                    {bcCategories.length === 0 ? (
                      <li className="px-3 py-2 text-xs text-muted-foreground">
                        No categories yet.
                      </li>
                    ) : (
                      bcCategories.map((cat) => {
                        const catProducts = filtered.products.filter(
                          (p) => p.category.id === cat.id,
                        );
                        const catExpanded = expandedCats.has(cat.id);
                        const catSaving = savingIds.has(cat.id);

                        return (
                          <li key={cat.id} className="rounded-lg">
                            <div className="flex flex-wrap items-center gap-2 px-2 py-2">
                              <button
                                type="button"
                                onClick={() => toggleCat(cat.id)}
                                className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
                                aria-expanded={catExpanded}
                                aria-label={
                                  catExpanded ? "Collapse" : "Expand"
                                }
                              >
                                {catExpanded ? (
                                  <IconChevronDown className="size-4" />
                                ) : (
                                  <IconChevronRight className="size-4" />
                                )}
                              </button>

                              <InlineEditor
                                value={cat.icon ?? ""}
                                onSave={(v) =>
                                  handleCategoryPatch(cat, { icon: v })
                                }
                                maxLength={8}
                                placeholder="🔥"
                                inputClassName="w-12"
                                ariaLabel={`Icon for ${cat.name}`}
                                disabled={catSaving}
                              />
                              <InlineEditor
                                value={cat.emojiId ?? ""}
                                onSave={(v) =>
                                  handleCategoryPatch(cat, { emojiId: v })
                                }
                                maxLength={64}
                                placeholder="Premium emoji ID"
                                inputClassName="w-32"
                                ariaLabel={`Telegram Premium emoji ID for ${cat.name}`}
                                disabled={catSaving}
                              />

                              <span className="min-w-0 flex-1 truncate text-sm">
                                {cat.name}
                                {cat.providerId !== null ? (
                                  <span className="ml-2 font-mono text-[10px] text-muted-foreground">
                                    #{cat.providerId}
                                  </span>
                                ) : null}
                              </span>

                              <span className="hidden text-xs text-muted-foreground sm:inline">
                                {cat._count.products} products
                              </span>

                              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                Sort
                                <InlineEditor
                                  value={String(cat.sortOrder)}
                                  onSave={(v) => {
                                    const n = Number(v);
                                    if (!Number.isFinite(n) || n < 0) {
                                      toast.add({
                                        title:
                                          "Sort must be a non-negative number",
                                        type: "error",
                                      });
                                      throw new Error("invalid");
                                    }
                                    return handleCategoryPatch(cat, {
                                      sortOrder: Math.trunc(n),
                                    });
                                  }}
                                  type="number"
                                  inputClassName="w-14"
                                  ariaLabel={`Sort order for ${cat.name}`}
                                  disabled={catSaving}
                                />
                              </span>

                              <ActiveToggle
                                isActive={cat.isActive}
                                saving={catSaving}
                                onToggle={(next) =>
                                  void handleCategoryPatch(cat, {
                                    isActive: next,
                                  })
                                }
                                entityName={cat.name}
                              />
                              <Button variant="ghost" size="icon-sm" disabled={catSaving} onClick={() => void handleDelete("category", cat.id, cat.name)} aria-label={`Delete ${cat.name}`}>
                                <IconTrash className="size-4 text-destructive" />
                              </Button>
                            </div>

                            {/* ── Products ── */}
                            {catExpanded && (
                              <ul className="space-y-0.5 pb-2 pl-8 pr-2">
                                {catProducts.length === 0 ? (
                                  <li className="px-3 py-2 text-xs text-muted-foreground">
                                    No products yet.
                                  </li>
                                ) : (
                                  catProducts.map((product) => {
                                    const prodSaving = savingIds.has(
                                      product.id,
                                    );
                                    return (
                                      <li
                                        key={product.id}
                                        className="flex flex-wrap items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted/40"
                                      >
                                        <span className="min-w-0 flex-1 truncate text-xs">
                                          {product.name}
                                        </span>
                                        <span className="text-xs tabular-nums text-muted-foreground">
                                          {formatPrice(product.sellPriceEtb)}
                                        </span>
                                        {!product.inStock ? (
                                          <span className="rounded bg-destructive/10 px-1.5 py-0.5 text-[10px] text-destructive">
                                            Out
                                          </span>
                                        ) : null}
                                        <ActiveToggle
                                          isActive={product.isActive}
                                          saving={prodSaving}
                                          onToggle={(next) =>
                                            void handleProductToggle(
                                              product,
                                              next,
                                            )
                                          }
                                          entityName={product.name}
                                        />
                                        <Button
                                          variant="ghost"
                                          size="icon-sm"
                                          onClick={() => {
                                            setEditingProduct(product);
                                            setEditOpen(true);
                                          }}
                                          aria-label={`Edit ${product.name}`}
                                        >
                                          <IconPencil className="size-3.5" />
                                        </Button>
                                      </li>
                                    );
                                  })
                                )}
                              </ul>
                            )}
                          </li>
                        );
                      })
                    )}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}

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
