import { Suspense } from "react";
import Link from "next/link";
import { IconHeart } from "@tabler/icons-react";

import { getUserFavourites } from "@/actions/user";
import { ProductRow } from "@/components/blocks/product-row";
import { buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata = {
  title: "Favourites",
  description: "Products you've saved for later.",
};

export default function FavouritesPage() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 pt-6 pb-24">
      <header className="space-y-1">
        <h1 className="font-heading text-xl font-extrabold tracking-tight sm:text-2xl">Favourites</h1>
        <p className="text-sm text-muted-foreground">
          Products you&apos;ve saved for later.
        </p>
      </header>

      <Suspense fallback={<FavouritesSkeleton />}>
        <FavouritesList />
      </Suspense>
    </div>
  );
}

async function FavouritesList() {
  let favourites: Awaited<ReturnType<typeof getUserFavourites>>;

  try {
    favourites = await getUserFavourites();
  } catch (error) {
    const unauthorized =
      error instanceof Error && error.message === "UNAUTHORIZED";

    return (
      <EmptyState
        title={unauthorized ? "Sign in required" : "Couldn't load favourites"}
        description={
          unauthorized
            ? "Please sign in to view your favourite products."
            : "Something went wrong. Please try again later."
        }
      />
    );
  }

  if (favourites.length === 0) {
    return (
      <EmptyState
        title="No favourites yet"
        description="Tap the heart on any product to save it here."
        actionHref="/"
        actionLabel="Browse products"
      />
    );
  }

  return (
    <ul className="space-y-2">
      {favourites.map((fav) => (
        <li key={fav.id}>
          <ProductRow product={fav.product} isFavorite />
        </li>
      ))}
    </ul>
  );
}

function EmptyState({
  title,
  description,
  actionHref,
  actionLabel,
}: {
  title: string;
  description: string;
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <IconHeart />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {actionHref && actionLabel ? (
        <EmptyContent>
          <Link href={actionHref} className={buttonVariants()}>
            {actionLabel}
          </Link>
        </EmptyContent>
      ) : null}
    </Empty>
  );
}

function FavouritesSkeleton() {
  return (
    <ul className="space-y-2" aria-hidden="true">
      {Array.from({ length: 5 }).map((_, i) => (
        <li
          key={i}
          className="flex items-center gap-3 rounded-lg border p-3"
        >
          <Skeleton className="size-12 shrink-0 rounded-md" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="h-8 w-16 rounded-md" />
        </li>
      ))}
    </ul>
  );
}