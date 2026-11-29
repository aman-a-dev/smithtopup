"use client";

import Link from "next/link";
import Image from "next/image";
import { motion } from "motion/react";
import {
  Card,
  CardContent,
  CardDescription,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { BigCategoryModel } from "@/generated/prisma/models";

interface BigCategoryCardProps {
  category: BigCategoryModel;
  /** Pass `true` for the first row of cards to improve LCP. */
  priority?: boolean;
}

export function BigCategoryCardSkeleton() {
  return (
    <Card className="overflow-hidden border-0 shadow-sm">
      <div className="relative aspect-[16/10] w-full bg-muted">
        <Skeleton className="absolute inset-0 rounded-none" />
      </div>
      <CardContent className="flex flex-1 flex-col gap-2 p-3 sm:p-4">
        <Skeleton className="h-5 w-1/2" />
        <Skeleton className="h-3.5 w-3/4" />
      </CardContent>
    </Card>
  );
}

export function BigCategoryCard({
  category,
  priority = false,
}: BigCategoryCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.98 }}
      className="h-full w-full"
    >
      <Link href={`/${category.id}`} className="group block h-full">
        <Card className="flex h-full flex-col overflow-hidden border shadow-sm transition-all duration-300 hover:border-primary/30 hover:shadow-lg">
          <div className="relative aspect-[16/10] w-full overflow-hidden bg-muted">
            {category.imageUrl ? (
              <Image
                src={`https://shop2topup.com/api/public/img/${category.imageUrl}?w=1200&q=85`}
                alt={category.name}
                fill
                sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                priority={priority}
                className="object-cover transition-transform duration-500 group-hover:scale-105"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-secondary to-muted text-5xl">
                {category.icon || "📦"}
              </div>
            )}
          </div>

          <CardContent className="flex flex-1 flex-col gap-1 p-3 sm:p-4">
            <CardTitle className="line-clamp-1 text-base sm:text-lg">
              {category.name}
            </CardTitle>
            {category.description && (
              <CardDescription className="line-clamp-2 text-xs sm:text-sm">
                {category.description}
              </CardDescription>
            )}
          </CardContent>
        </Card>
      </Link>
    </motion.div>
  );
}