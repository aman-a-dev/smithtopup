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

function CategorySkeleton() {
  return (
    <div className="p-4 space-y-4">
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-24 rounded-full" />
        ))}
      </div>
      <div className="space-y-2">
        {Array.from({ length: 10 }).map((_, i) => (
          <Skeleton key={i} className="h-16 w-full rounded-lg" />
        ))}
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
          <h1 className="text-2xl font-bold tracking-tight">{bigCategory.name}</h1>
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