import { getAllBigCategories } from "@/actions/user";
import { BigCategoryCard, BigCategoryCardSkeleton } from "@/components/blocks/big-category-card";
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription } from "@/components/ui/empty";
import { Suspense } from "react";

async function BigCategoriesList() {

  const categories = await getAllBigCategories();


  if (!categories || categories.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>No Categories Found</EmptyTitle>
          <EmptyDescription>
            We couldn't find any big categories at the moment. Please check back later.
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

export default function HomePage() {
  return (
    <div className="min-h-screen pb-20">
      <header className="p-4 pb-2">
        <h1 className="text-2xl font-bold tracking-tight">Shop Catalog</h1>
        <p className="text-muted-foreground text-sm">Choose a category to start shopping</p>
      </header>

      <Suspense
        fallback={
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <BigCategoryCardSkeleton key={i} />
            ))}
          </div>
        }
      >
        <BigCategoriesList />
      </Suspense>
    </div>
  );
}