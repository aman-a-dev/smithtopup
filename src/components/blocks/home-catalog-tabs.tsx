"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { IconChevronRight, IconHandClick, IconShoppingBag } from "@tabler/icons-react";
import { getManualCategories, getRootManualProducts } from "@/actions/manual";
import { Skeleton } from "@/components/ui/skeleton";
import { cn, formatPrice } from "@/lib/utils";

type ManualCategory = {
  id: string; name: string; icon?: string | null; imageUrl?: string | null; description?: string | null;
  children?: Array<{ id: string; name: string; priceEtb: number | string; icon?: string | null; imageUrl?: string | null }>;
};
type ManualProduct = {
  id: string; name: string; icon?: string | null; imageUrl?: string | null; description?: string | null; priceEtb: number | string;
};

export function HomeCatalogTabs({ children }: { children: React.ReactNode }) {
  const [tab, setTab] = useState<"ordinary" | "manual">("ordinary");
  const [categories, setCategories] = useState<ManualCategory[] | null>(null);
  const [rootProducts, setRootProducts] = useState<ManualProduct[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (tab !== "manual" || categories !== null) return;
    let cancelled = false;
    (async () => {
      try {
        const [cats, roots] = await Promise.all([getManualCategories(), getRootManualProducts()]);
        if (cancelled) return;
        setCategories(cats as unknown as ManualCategory[]);
        setRootProducts(roots as unknown as ManualProduct[]);
      } catch { if (!cancelled) setError("Couldn't load manual products. Please try again."); }
    })();
    return () => { cancelled = true; };
  }, [tab, categories]);

  return (
    <div>
      <div className="px-4 pb-2" role="tablist" aria-label="Catalog type">
        <div className="grid grid-cols-2 gap-1 rounded-full border bg-muted/50 p-1">
          <button type="button" role="tab" aria-selected={tab === "ordinary"} onClick={() => setTab("ordinary")} className={cn("inline-flex min-h-10 items-center justify-center gap-2 rounded-full px-3 text-sm font-medium transition-colors", tab === "ordinary" ? "bg-background shadow-sm" : "text-muted-foreground")}>
            <IconShoppingBag className="size-4 shrink-0" /> <span className="truncate">Ordinary</span>
          </button>
          <button type="button" role="tab" aria-selected={tab === "manual"} onClick={() => setTab("manual")} className={cn("inline-flex min-h-10 items-center justify-center gap-2 rounded-full px-3 text-sm font-medium transition-colors", tab === "manual" ? "bg-background shadow-sm" : "text-muted-foreground")}>
            <IconHandClick className="size-4 shrink-0" /> <span className="truncate">Manual</span>
          </button>
        </div>
      </div>

      {tab === "ordinary" ? children : (
        <div className="space-y-6 px-4 py-2 pb-6">
          {error ? <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" role="alert">{error}</p> : null}
          {categories === null && !error ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2" aria-hidden>
              {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-44 w-full rounded-xl" />)}
            </div>
          ) : (
            <>
              {categories && categories.length > 0 ? (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {categories.map((cat) => (
                    <Link key={cat.id} href={`/manual/${cat.id}`} className="group overflow-hidden rounded-xl border bg-card transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <div className="relative aspect-[16/7] w-full overflow-hidden bg-muted sm:aspect-[16/6]">
                        {cat.imageUrl ? (
                          <Image src={cat.imageUrl} alt="" fill sizes="(max-width: 768px) 100vw, 50vw" className="object-cover transition-transform duration-500 group-hover:scale-105" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-secondary/50 to-muted"><span className="text-6xl">{cat.icon || "📦"}</span></div>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-3 p-4">
                        <div className="min-w-0">
                          <p className="truncate font-heading text-base font-extrabold">{cat.name}</p>
                          <p className="text-xs text-muted-foreground">{cat.children?.length ?? 0} product{(cat.children?.length ?? 0) === 1 ? "" : "s"} · fulfilled manually</p>
                        </div>
                        <IconChevronRight className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </Link>
                  ))}
                </div>
              ) : null}

              {rootProducts.length > 0 ? (
                <section className="space-y-3">
                  <h2 className="font-heading text-base font-extrabold">Manual products</h2>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {rootProducts.map((p) => (
                      <Link key={p.id} href={`/manual/checkout/${p.id}`} className="flex min-w-0 items-center gap-3 rounded-xl border bg-card p-3 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        {p.imageUrl ? <Image src={p.imageUrl} alt="" width={56} height={56} className="size-14 shrink-0 rounded-lg object-cover" /> : <span className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-muted text-2xl">{p.icon || "📦"}</span>}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{p.name}</span>
                          <span className="block text-sm font-semibold tabular-nums">{formatPrice(p.priceEtb)}</span>
                        </span>
                        <IconChevronRight className="size-5 shrink-0 text-muted-foreground" />
                      </Link>
                    ))}
                  </div>
                </section>
              ) : null}

              {(!categories || categories.length === 0) && rootProducts.length === 0 && !error ? (
                <div className="rounded-xl border border-dashed p-8 text-center">
                  <p className="font-heading text-base font-extrabold">No manual products yet</p>
                  <p className="mt-1 text-sm text-muted-foreground">Manual products will appear here once the shop adds them.</p>
                </div>
              ) : null}
            </>
          )}
        </div>
      )}
    </div>
  );
}
