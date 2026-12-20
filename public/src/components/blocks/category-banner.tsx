import Image from "next/image";
import type { CategoryModel } from "@/generated/prisma/models";
import type { Serialized } from "@/lib/utils";

interface CategoryBannerProps {
  category: Serialized<CategoryModel>;
  priority?: boolean;
}

/**
 * Hero banner shown at the top of a category tab.
 *
 * Uses the category image as a background with a bottom gradient overlay
 * so the name/description stay readable. Falls back to a themed gradient
 * with the category icon when no image exists.
 */
export function CategoryBanner({ category, priority = false }: CategoryBannerProps) {
  const hasImage = !!category.imageUrl;

  return (
    <div className="relative aspect-[2.5/1] w-full overflow-hidden rounded-[1.25rem] bg-muted shadow-sm sm:rounded-[1.75rem]">
      {/* Background: image or themed fallback */}
      {hasImage ? (
        <Image
          src={`https://shop2topup.com/api/public/img/${category.imageUrl}?w=1400&q=85`}
          alt={category.name}
          fill
          sizes="(max-width: 640px) 100vw, 640px"
          priority={priority}
          className="object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-primary via-primary/70 to-secondary">
          <span className="text-6xl sm:text-7xl">{category.icon || "🎮"}</span>
        </div>
      )}

      {/* Bottom gradient — guarantees readable text in both cases */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />

      {/* Text overlay */}
      <div className="absolute inset-x-0 bottom-0 z-10 p-4 sm:p-5">
        <div className="flex items-center gap-2">
          {category.icon && hasImage && (
            <span className="text-lg leading-none">{category.icon}</span>
          )}
          <h2 className="text-lg font-bold tracking-tight text-white drop-shadow-sm sm:text-xl">
            {category.name}
          </h2>
        </div>
        {category.description && (
          <p className="mt-1 line-clamp-2 max-w-md text-xs text-white/90 sm:text-sm">
            {category.description}
          </p>
        )}
      </div>
    </div>
  );
}