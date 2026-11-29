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

      {categories.map((category, index) => (
        <BigCategoryCard
          key={category.id}
          category={category}
          priority={index < 2}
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
            <BigCategoryCardSkeleton />
            <BigCategoryCardSkeleton />
          </div>
        }
      >
        <BigCategoriesList />
      </Suspense>
    </div>
  );
}