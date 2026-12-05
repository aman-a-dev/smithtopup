
import { BigCategoryCardSkeleton } from "@/components/blocks/big-category-card";

export default function HomeLoading() {
  return (
    <div className="min-h-screen pb-20">
      <header className="p-4 pb-2 space-y-2">
        <div className="h-8 w-48 rounded bg-muted animate-pulse" />
        <div className="h-4 w-64 rounded bg-muted animate-pulse" />
      </header>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <BigCategoryCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}