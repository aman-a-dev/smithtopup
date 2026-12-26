import Link from "next/link";
import { IconArrowLeft } from "@tabler/icons-react";
import { getAllCategories, getBigCategoryById } from "@/actions/user";
import { CategoryTap } from "@/components/blocks/category-tap";
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { notFound } from "next/navigation";
import { Suspense } from "react";

interface PageProps {
  params: Promise<{ categoryId: string }>;
}

async function CategoryContent({ bigCategoryId }: { bigCategoryId: string }) {
  const categories = await getAllCategories(bigCategoryId);

  if (!categories || categories.length === 0) {
    return (
      <Empty className="mt-8">
        <EmptyHeader>
          <EmptyTitle>No Sub-Categories</EmptyTitle>
          <EmptyDescription>
            This category doesn't have any active sub-categories yet.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return <CategoryTap bigCategoryId={bigCategoryId} categories={categories} />;
}

/**
 * Mirrors the loaded CategoryTap layout so the transition to real content
 * causes zero layout shift:
 *   sticky tabs row → hero banner (aspect 2.5:1) → product rows
 */
function CategorySkeleton() {
  return (
    <div className="w-full space-y-4">
      {/* Sticky tabs skeleton — matches TabsList pill row */}
      <div className="sticky top-0 z-10 bg-background/95 pb-2 pt-2 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="flex gap-2 overflow-hidden">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-24 shrink-0 rounded-full" />
          ))}
        </div>
      </div>

      <div className="mt-4 space-y-4">
        {/* Hero banner skeleton — matches CategoryBanner aspect-[2.5/1] */}
        <div className="relative aspect-[2.5/1] w-full overflow-hidden rounded-[1.25rem] bg-muted shadow-sm sm:rounded-[1.75rem]">
          <Skeleton className="absolute inset-0 rounded-none" />
          {/* Fake gradient + text placeholders to match the real overlay */}
          <div className="absolute inset-x-0 bottom-0 z-10 space-y-2 p-4 sm:p-5">
            <Skeleton className="h-5 w-32 rounded-md bg-foreground/10" />
            <Skeleton className="h-3 w-56 max-w-full rounded-md bg-foreground/10" />
          </div>
        </div>

        {/* Product rows skeleton — matches ProductRow Item layout */}
        <div className="space-y-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center gap-3 rounded-xl border border-border/60 bg-card px-3 py-2.5 shadow-sm"
            >
              {/* Circular type badge */}
              <Skeleton className="size-10 shrink-0 rounded-full" />

              {/* Name + price/type pill */}
              <div className="min-w-0 flex-1 space-y-1.5">
                <Skeleton className="h-4 w-2/3 rounded-md" />
                <div className="flex items-center gap-2">
                  <Skeleton className="h-5 w-16 rounded-md" />
                  <Skeleton className="h-4 w-24 rounded-full" />
                </div>
              </div>

              {/* Heart + Buy buttons */}
              <div className="flex shrink-0 items-center gap-1.5">
                <Skeleton className="size-8 rounded-full" />
                <Skeleton className="h-8 w-16 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default async function CategoryPage({ params }: PageProps) {
  const { categoryId } = await params;

  // Small blocking query so `notFound()` fires before we stream.
  const bigCategory = await getBigCategoryById(categoryId);
  if (!bigCategory) notFound();

  return (
    <div className="min-h-screen pb-20 mx-4">
      {/* Header with Back Button */}
      <header className="flex items-start gap-3 p-4 pb-2">
        <Link
          href="/"
          className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-sm transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Back to home"
        >
          <IconArrowLeft className="size-4" />
        </Link>

        <div className="space-y-1 flex-1">
          <h1 className="font-heading text-xl font-extrabold tracking-tight sm:text-2xl">{bigCategory.name}</h1>
          {bigCategory.description ? (
            <p className="text-muted-foreground text-sm line-clamp-2">
              {bigCategory.description}
            </p>
          ) : (
            <p className="text-muted-foreground text-sm">
              Pick a sub-category below to start shopping.
            </p>
          )}
        </div>
      </header>

      <Suspense fallback={<CategorySkeleton />}>
        <CategoryContent bigCategoryId={categoryId} />
      </Suspense>
    </div>
  );
}