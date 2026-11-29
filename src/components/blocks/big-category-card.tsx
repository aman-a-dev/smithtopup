"use client";

import Link from "next/link";
import Image from "next/image";
import { motion, useReducedMotion } from "motion/react";
import { Skeleton } from "@/components/ui/skeleton";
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
    <div className="w-full">
      {/* Image Skeleton */}
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[2rem] bg-muted sm:rounded-[2.5rem]">
        <Skeleton className="absolute inset-0 rounded-none" />
        <div className="absolute inset-0 -translate-x-full animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-white/10 to-transparent" />
      </div>
      {/* Text Skeleton */}
      <div className="mt-5 space-y-2 px-1 sm:mt-6">
        <Skeleton className="h-8 w-48 sm:h-9" />
        <Skeleton className="h-5 w-64 max-w-full sm:h-6" />
      </div>
    </div>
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
      initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
      animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      transition={{
        duration: 0.5,
        ease: [0.21, 0.47, 0.32, 0.98],
        delay: index * 0.08,
      }}
      whileHover={shouldReduceMotion ? undefined : { y: -4 }}
      whileTap={shouldReduceMotion ? undefined : { scale: 0.98 }}
      className="h-full w-full"
    >
      <Link 
        href={`/${category.id}`} 
        className="group block h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-4 rounded-[2rem]"
      >
        <div className="flex h-full flex-col">
          {/* Image Container - Large rounded corners like reference */}
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[2rem] bg-muted shadow-sm transition-shadow duration-500 group-hover:shadow-xl group-hover:shadow-primary/10 sm:rounded-[2.5rem]">
            {category.imageUrl ? (
              <>
                <Image
                  src={`https://shop2topup.com/api/public/img/${category.imageUrl}?w=1200&q=85`}
                  alt={category.name}
                  fill
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                  priority={priority}
                  className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.21,0.47,0.32,0.98)] group-hover:scale-105"
                />
                
                {/* Subtle gradient overlay for depth */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
                
                {/* Shine effect on hover */}
                <div className="absolute inset-0 -translate-x-full skew-x-12 bg-gradient-to-r from-transparent via-white/10 to-transparent transition-transform duration-1000 ease-out group-hover:translate-x-full" />
              </>
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-secondary/50 to-muted transition-all duration-500 group-hover:from-secondary group-hover:to-muted">
                <span className="text-6xl transition-transform duration-500 group-hover:scale-110">
                  {category.icon || "📦"}
                </span>
              </div>
            )}

            {/* Optional Badge - Top Right */}
            <div className="absolute right-4 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-background/90 opacity-0 shadow-md backdrop-blur-sm transition-all duration-300 group-hover:opacity-100 group-hover:translate-y-0 translate-y-2">
              <svg 
                className="h-4 w-4 text-foreground transition-transform duration-300 group-hover:rotate-45" 
                fill="none" 
                viewBox="0 0 24 24" 
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 17L17 7M7 7h10v10" />
              </svg>
            </div>
          </div>

          {/* Content - Below image like reference */}
          <div className="mt-5 flex flex-col gap-1.5 px-1 sm:mt-6 sm:gap-2">
            <h3 className="text-3xl font-bold tracking-tight text-foreground transition-colors duration-300 group-hover:text-primary sm:text-4xl">
              {category.name}
            </h3>
            
            {category.description && (
              <p className="text-base leading-relaxed text-muted-foreground sm:text-lg">
                {category.description}
              </p>
            )}

            {/* Optional: Underline accent on hover */}
            <div className="mt-2 h-0.5 w-12 bg-primary/0 transition-all duration-500 ease-out group-hover:w-24 group-hover:bg-primary/100" />
          </div>
        </div>
      </Link>
    </motion.div>
  );
}
