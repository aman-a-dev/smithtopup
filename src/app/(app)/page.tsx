import { getAllBigCategories } from "@/actions/user";
import {
  BigCategoryCard,
  BigCategoryCardSkeleton,
} from "@/components/blocks/big-category-card";
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
} from "@/components/ui/empty";
import { Suspense } from "react";
import { HomeCatalogTabs } from "@/components/blocks/home-catalog-tabs";

// The catalog is edited by the admin (seed / sync / product edits) at any
// time. It MUST NOT be pre-rendered at build time — otherwise you keep
// serving stale big-categories after a fresh seed.
export const dynamic = "force-dynamic";

async function BigCategoriesList() {
  const categories = await getAllBigCategories();

  if (!categories || categories.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>No Categories Found</EmptyTitle>
          <EmptyDescription>
            We couldn&apos;t find any big categories at the moment. Please check
            back later.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4">
      {categories.map((cat, i) => (
        <BigCategoryCard
          key={cat.id}
          category={cat}
          priority={i < 4}
          index={i}
        />
      ))}
    </div>
  );
}

function BigCategoriesGridSkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4">
      {Array.from({ length: 5 }).map((_, i) => (
        <BigCategoryCardSkeleton key={i} />
      ))}
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="min-h-screen pb-20">
      <header className="p-4 pb-2">
        <h1 className="font-heading text-2xl font-extrabold tracking-tight sm:text-3xl">SmithTopup</h1>
        <p className="text-muted-foreground text-sm">
          Choose a category to start shopping
        </p>
      </header>

      <HomeCatalogTabs>
        <Suspense fallback={<BigCategoriesGridSkeleton />}>
          <BigCategoriesList />
        </Suspense>
      </HomeCatalogTabs>
    </div>
  );
}