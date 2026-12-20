"use client";

import { useEffect, useState } from "react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { CategoryBanner } from "./category-banner";
import { ProductRow } from "./product-row";
import { getUserFavourites } from "@/actions/user";
import type { CategoryModel, ProductModel } from "@/generated/prisma/models";
import type { Serialized } from "@/lib/utils";

interface CategoryTapProps {
  bigCategoryId: string;
  categories: Serialized<CategoryModel & { products: ProductModel[] }>[];
}

export function CategoryTap({ bigCategoryId, categories }: CategoryTapProps) {
  const [activeTab, setActiveTab] = useState(categories[0]?.id || "");
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    getUserFavourites()
      .then((favs) => {
        if (cancelled) return;
        setFavoriteIds(new Set(favs.map((f) => f.productId)));
      })
      .catch(() => {
        /* favourites are optional UI sugar — ignore failure silently */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (categories.length === 0) return null;

  return (
    <div className="w-full space-y-4">
      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        orientation="horizontal"
        className="w-full"
      >
        <div className="sticky top-0 z-10 bg-background/95 pb-2 pt-2 backdrop-blur supports-[backdrop-filter]:bg-background/60">
          <TabsList className="no-scrollbar w-full justify-start overflow-x-auto">
            {categories.map((cat) => (
              <TabsTrigger key={cat.id} value={cat.id}>
                {cat.icon && <span className="mr-1">{cat.icon}</span>}
                {cat.name}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {categories.map((cat) => (
          <TabsContent
            key={cat.id}
            value={cat.id}
            className="mt-4 space-y-4 focus-visible:outline-none"
          >
            <CategoryBanner
              category={cat}
              priority={cat.id === activeTab}
            />

            <div className="space-y-2">
              {cat.products.length > 0 ? (
                cat.products.map((product) => (
                  <ProductRow
                    key={product.id}
                    product={product}
                    isFavorite={favoriteIds.has(product.id)}
                  />
                ))
              ) : (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  No products available in this category.
                </div>
              )}
            </div>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}