import { Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import prisma from "@/lib/prisma";
import { serializeDecimals, formatPrice } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export const dynamic = "force-dynamic";

export default async function ManualCategoryPage({ params }: { params: Promise<{ categoryId: string }> }) {
  const { categoryId } = await params;
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 pt-6 pb-24">
      <Link href="/" className={buttonVariants({ variant: "ghost", size: "sm" })}><IconChevronLeft className="size-4" /> Back to shop</Link>
      <Suspense fallback={<div className="space-y-3" aria-hidden>{Array.from({length:4}).map((_,i)=><Skeleton key={i} className="h-20 w-full rounded-xl" />)}</div>}>
        <ManualCategoryContent categoryId={categoryId} />
      </Suspense>
    </div>
  );
}

async function ManualCategoryContent({ categoryId }: { categoryId: string }) {
  const category = await prisma.manualProduct.findFirst({
    where: { id: categoryId, isActive: true, isCategory: true },
    include: { children: { where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] } },
  });
  if (!category) notFound();
  const data = serializeDecimals(category) as unknown as {
    id: string; name: string; icon?: string | null; imageUrl?: string | null; description?: string | null;
    children: Array<{ id: string; name: string; icon?: string | null; imageUrl?: string | null; description?: string | null; priceEtb: number | string; isCategory: boolean }>;
  };
  const products = data.children.filter((c) => !c.isCategory);
  const subCategories = data.children.filter((c) => c.isCategory);

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="font-heading text-xl font-extrabold tracking-tight sm:text-2xl">{data.icon ? `${data.icon} ` : ""}{data.name}</h1>
        <p className="text-sm text-muted-foreground">{data.description || "Choose a product to continue."}</p>
      </header>

      {subCategories.length > 0 ? (
        <section className="space-y-3">
          <h2 className="font-heading text-base font-extrabold">Categories</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {subCategories.map((c) => (
              <Link key={c.id} href={`/manual/${c.id}`} className="flex min-w-0 items-center gap-3 rounded-xl border bg-card p-3 transition-colors hover:bg-muted/40">
                {c.imageUrl ? <Image src={c.imageUrl} alt="" width={56} height={56} className="size-14 shrink-0 rounded-lg object-cover" /> : <span className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-muted text-2xl">{c.icon || "📦"}</span>}
                <span className="min-w-0 flex-1 truncate font-medium">{c.name}</span><IconChevronRight className="size-5 shrink-0 text-muted-foreground" />
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {products.length > 0 ? (
        <section className="space-y-3">
          <h2 className="font-heading text-base font-extrabold">Products</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {products.map((p) => (
              <Link key={p.id} href={`/manual/checkout/${p.id}`} className="flex min-w-0 items-center gap-3 rounded-xl border bg-card p-3 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {p.imageUrl ? <Image src={p.imageUrl} alt="" width={56} height={56} className="size-14 shrink-0 rounded-lg object-cover" /> : <span className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-muted text-2xl">{p.icon || "📦"}</span>}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{p.name}</span>
                  {p.description ? <span className="block truncate text-xs text-muted-foreground">{p.description}</span> : null}
                  <span className="block text-sm font-semibold tabular-nums">{formatPrice(p.priceEtb)}</span>
                </span>
                <IconChevronRight className="size-5 shrink-0 text-muted-foreground" />
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {products.length === 0 && subCategories.length === 0 ? (
        <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No products in this category yet. Please check back later.</div>
      ) : null}
    </div>
  );
}
