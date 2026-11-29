"use client";

import Link from "next/link";
import Image from "next/image";
import { motion, useReducedMotion } from "motion/react";
import {
  Card,
  CardContent,
  CardDescription,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { IconArrowUpRight } from "@tabler/icons-react";
import type { BigCategoryModel } from "@/generated/prisma/models";

interface BigCategoryCardProps {
  category: BigCategoryModel;
  /** Pass `true` for the first row of cards to improve LCP. */
  priority?: boolean;
  /** Stagger index for entrance animation */
  index?: number;
}

export function BigCategoryCardSkeleton() {
  return (
    <Card className="overflow-hidden border-0 shadow-sm">
      <div className="relative aspect-[16/10] w-full bg-muted">
        <Skeleton className="absolute inset-0 rounded-none" />
        {/* Shimmer effect */}
        <div className="absolute inset-0 -translate-x-full animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-white/10 to-transparent" />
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
  index = 0,
}: BigCategoryCardProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 20, scale: 0.95 }}
      animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
      transition={{
        duration: 0.4,
        ease: [0.21, 0.47, 0.32, 0.98], // Custom cubic-bezier for smoother feel
        delay: index * 0.05, // Stagger effect
      }}
      whileHover={shouldReduceMotion ? undefined : { y: -4 }}
      whileTap={shouldReduceMotion ? undefined : { scale: 0.98 }}
      className="h-full w-full"
    >
      <Link href={`/${category.id}`} className="group block h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 rounded-xl">
        <Card className="relative flex h-full flex-col overflow-hidden rounded-xl border bg-card shadow-sm transition-all duration-500 ease-out hover:shadow-xl hover:shadow-primary/5 hover:border-primary/20">
          {/* Image Container with Overlay Effects */}
          <div className="relative aspect-[16/10] w-full overflow-hidden bg-muted">
            {category.imageUrl ? (
              <>
                <motion.div
                  className="absolute inset-0 z-10"
                  initial={false}
                >
                  <Image
                    src={`https://shop2topup.com/api/public/img/${category.imageUrl}?w=1200&q=85`}
                    alt={category.name}
                    fill
                    sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                    priority={priority}
                    className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.21,0.47,0.32,0.98)] group-hover:scale-110"
                  />
                </motion.div>

                {/* Gradient Overlay - appears on hover */}
                <div className="absolute inset-0 z-20 bg-gradient-to-t from-black/60 via-black/0 to-black/0 opacity-0 transition-opacity duration-500 group-hover:opacity-100" />

                {/* Shine/Shimmer effect on hover */}
                <div className="absolute inset-0 z-30 -translate-x-full skew-x-12 bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-1000 ease-out group-hover:translate-x-full" />
              </>
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary/5 via-secondary/50 to-muted transition-all duration-500 group-hover:from-primary/10 group-hover:to-secondary">
                <span className="text-5xl transition-transform duration-500 group-hover:scale-110 group-hover:-rotate-3">
                  {category.icon || "📦"}
                </span>
              </div>
            )}

            {/* Badge/Arrow Indicator */}
            <div className="absolute right-3 top-3 z-40 flex h-8 w-8 items-center justify-center rounded-full bg-background/80 backdrop-blur-md opacity-0 shadow-sm transition-all duration-300 group-hover:opacity-100 group-hover:translate-x-0 translate-x-2">
              <IconArrowUpRight className="h-4 w-4 text-foreground transition-transform duration-300 group-hover:rotate-45" />
            </div>
          </div>

          {/* Content */}
          <CardContent className="relative flex flex-1 flex-col gap-1.5 p-4 sm:p-5">
            {/* Accent line that expands on hover */}
            <div className="absolute left-0 top-0 h-full w-1 bg-gradient-to-b from-primary/50 to-primary/0 scale-y-0 transition-transform duration-500 origin-top group-hover:scale-y-100" />

            <div className="flex items-start justify-between gap-2">
              <CardTitle className="line-clamp-1 text-base font-semibold tracking-tight sm:text-lg group-hover:text-primary transition-colors duration-300">
                {category.name}
              </CardTitle>
            </div>

            {category.description && (
              <CardDescription className="line-clamp-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                {category.description}
              </CardDescription>
            )}

            {/* Subtle indicator line */}
            <div className="mt-auto pt-2">
              <div className="h-px w-full bg-border/50">
                <div className="h-full w-0 bg-primary transition-all duration-500 ease-out group-hover:w-full" />
              </div>
            </div>
          </CardContent>

          {/* Click ripple effect container */}
          <div className="absolute inset-0 -z-10 bg-gradient-to-br from-primary/5 to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100 rounded-xl" />
        </Card>
      </Link>
    </motion.div>
  );
}
