// "use client";

// import { useState, useTransition } from "react";
// import Image from "next/image";
// import {
//   IconHeart,
//   IconHeartFilled,
//   IconShoppingBag,
// } from "@tabler/icons-react";

// import {
//   Item,
//   ItemMedia,
//   ItemContent,
//   ItemTitle,
//   ItemDescription,
//   ItemActions,
// } from "@/components/ui/item";
// import { Button } from "@/components/ui/button";
// import { Spinner } from "@/components/ui/spinner";
// import {
//   Drawer,
//   DrawerContent,
//   DrawerDescription,
//   DrawerHeader,
//   DrawerTitle,
// } from "@/components/ui/drawer";
// import { toast } from "@/components/ui/toast";
// import { toggleFavorite } from "@/actions/user";
// import {
//   VerificationForm,
//   type VerifiedPlayer,
// } from "./verification-form";
// import { Checkout, CheckoutSuccess } from "./checkout";
// import type { ProductModel } from "@/generated/prisma/models";
// import { formatPrice, type Serialized } from "@/lib/utils";

// type ProductWithRelations = Serialized<ProductModel> & {
//   category?: {
//     imageUrl?: string | null;
//     icon?: string | null;
//     bigCategory?: {
//       imageUrl?: string | null;
//       icon?: string | null;
//     } | null;
//   } | null;
// };

// interface ProductRowProps {
//   product: ProductWithRelations;
//   isFavorite?: boolean;
// }

// type Step = "verify" | "checkout" | "success";

// export function ProductRow({ product, isFavorite = false }: ProductRowProps) {
//   const [favorite, setFavorite] = useState(isFavorite);
//   const [isPendingFavorite, startFavoriteTransition] = useTransition();

//   const [drawerOpen, setDrawerOpen] = useState(false);
//   const [step, setStep] = useState<Step>("verify");
//   const [verified, setVerified] = useState<VerifiedPlayer | null>(null);
//   const [successData, setSuccessData] = useState<{
//     reference: string;
//     warning?: boolean;
//   } | null>(null);

//   const imageUrl =
//     product.category?.imageUrl || product.category?.bigCategory?.imageUrl;
//   const icon =
//     product.category?.icon || product.category?.bigCategory?.icon || "🎮";

//   function handleToggleFavorite() {
//     if (isPendingFavorite) return;
//     const next = !favorite;
//     setFavorite(next);

//     startFavoriteTransition(async () => {
//       try {
//         await toggleFavorite(product.id);
//         toast.add({
//           type: "success",
//           title: next ? "Added to favourites" : "Removed from favourites",
//         });
//       } catch (error) {
//         setFavorite(!next);
//         const isAuth =
//           error instanceof Error && error.message === "UNAUTHORIZED";
//         toast.add({
//           type: "error",
//           title: "Couldn't update favourites",
//           description: isAuth
//             ? "Please sign in to manage favourites."
//             : "Something went wrong. Please try again.",
//         });
//       }
//     });
//   }

//   function openBuyFlow() {
//     setStep("verify");
//     setVerified(null);
//     setSuccessData(null);
//     setDrawerOpen(true);
//   }

//   function handleVerified(data: VerifiedPlayer) {
//     setVerified(data);
//     setStep("checkout");
//   }

//   function handleOrderSuccess(result: {
//     orderId: string;
//     reference: string;
//     warning?: boolean;
//   }) {
//     setSuccessData({ reference: result.reference, warning: result.warning });
//     setStep("success");
//   }

//   function handleDrawerChange(open: boolean) {
//     setDrawerOpen(open);
//     if (!open) {
//       // Reset after close animation
//       setTimeout(() => {
//         setStep("verify");
//         setVerified(null);
//         setSuccessData(null);
//       }, 250);
//     }
//   }

//   return (
//     <>
//       <Item
//         variant="outline"
//         size="sm"
//         className="group transition-colors hover:bg-muted/50"
//       >
//         <ItemMedia variant="image">
//           {imageUrl ? (
//             <Image
//               src={`https://shop2topup.com/api/public/img/${imageUrl}?w=128&q=80`}
//               alt={product.name}
//               width={64}
//               height={64}
//               quality={90}
//               className="size-full object-cover"
//             />
//           ) : (
//             <div className="flex size-full items-center justify-center bg-secondary text-lg">
//               {icon}
//             </div>
//           )}
//         </ItemMedia>

//         <ItemContent>
//           <ItemTitle>{product.name}</ItemTitle>
//           <ItemDescription>
//             {formatPrice(product.sellPriceEtb)} •{" "}
//             {product.productType === "TOPUP" ? "Direct Top-up" : "Voucher"}
//           </ItemDescription>
//         </ItemContent>

//         <ItemActions>
//           <Button
//             type="button"
//             variant="ghost"
//             size="icon"
//             onClick={handleToggleFavorite}
//             disabled={isPendingFavorite}
//             aria-label={favorite ? "Remove from favourites" : "Add to favourites"}
//             aria-pressed={favorite}
//             className="shrink-0"
//           >
//             {isPendingFavorite ? (
//               <Spinner className="size-4" />
//             ) : favorite ? (
//               <IconHeartFilled className="size-4 text-destructive" />
//             ) : (
//               <IconHeart className="size-4" />
//             )}
//           </Button>

//           <Button
//             type="button"
//             size="sm"
//             variant="secondary"
//             onClick={openBuyFlow}
//           >
//             <IconShoppingBag className="size-4" />
//             Buy
//           </Button>
//         </ItemActions>
//       </Item>

//       <Drawer open={drawerOpen} onOpenChange={handleDrawerChange}>
//         <DrawerContent>
//           <DrawerHeader>
//             <DrawerTitle>
//               {step === "verify"
//                 ? "Verify player"
//                 : step === "checkout"
//                   ? "Complete payment"
//                   : "Order submitted"}
//             </DrawerTitle>
//             <DrawerDescription>
//               {step === "verify"
//                 ? "Enter the details for the account you're topping up."
//                 : step === "checkout"
//                   ? "Transfer the exact amount and paste your receipt."
//                   : "You're all set."}
//             </DrawerDescription>
//           </DrawerHeader>

//           <div className="flex-1 overflow-y-auto overscroll-contain">
//             {step === "verify" && (
//               <VerificationForm product={product} onVerified={handleVerified} />
//             )}
//             {step === "checkout" && verified && (
//               <Checkout
//                 product={product}
//                 verified={verified}
//                 onSuccess={handleOrderSuccess}
//               />
//             )}
//             {step === "success" && successData && (
//               <CheckoutSuccess
//                 reference={successData.reference}
//                 warning={successData.warning}
//                 onClose={() => handleDrawerChange(false)}
//               />
//             )}
//           </div>
//         </DrawerContent>
//       </Drawer>
//     </>
//   );
// }
"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import {
  IconHeart,
  IconHeartFilled,
  IconShoppingBag,
  IconCheck,
  IconUser,
  IconCreditCard,
  IconX,
} from "@tabler/icons-react";

import {
  Item,
  ItemMedia,
  ItemContent,
  ItemTitle,
  ItemDescription,
  ItemActions,
} from "@/components/ui/item";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerClose,
} from "@/components/ui/drawer";
import { toast } from "@/components/ui/toast";
import { toggleFavorite } from "@/actions/user";
import {
  VerificationForm,
  type VerifiedPlayer,
} from "./verification-form";
import { Checkout, CheckoutSuccess } from "./checkout";
import type { ProductModel } from "@/generated/prisma/models";
import { formatPrice, type Serialized } from "@/lib/utils";

type ProductWithRelations = Serialized<ProductModel> & {
  category?: {
    imageUrl?: string | null;
    icon?: string | null;
    bigCategory?: {
      imageUrl?: string | null;
      icon?: string | null;
    } | null;
  } | null;
};

interface ProductRowProps {
  product: ProductWithRelations;
  isFavorite?: boolean;
}

type Step = "verify" | "checkout" | "success";

export function ProductRow({ product, isFavorite = false }: ProductRowProps) {
  const [favorite, setFavorite] = useState(isFavorite);
  const [isPendingFavorite, startFavoriteTransition] = useTransition();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [step, setStep] = useState<Step>("verify");
  const [verified, setVerified] = useState<VerifiedPlayer | null>(null);
  const [successData, setSuccessData] = useState<{
    reference: string;
    warning?: boolean;
  } | null>(null);

  const imageUrl =
    product.category?.imageUrl || product.category?.bigCategory?.imageUrl;
  const icon =
    product.category?.icon || product.category?.bigCategory?.icon || "🎮";

  const isTopup = product.productType === "TOPUP";

  function handleToggleFavorite() {
    if (isPendingFavorite) return;
    const next = !favorite;
    setFavorite(next);

    startFavoriteTransition(async () => {
      try {
        await toggleFavorite(product.id);
        toast.add({
          type: "success",
          title: next ? "Added to favourites" : "Removed from favourites",
        });
      } catch (error) {
        setFavorite(!next);
        const isAuth =
          error instanceof Error && error.message === "UNAUTHORIZED";
        toast.add({
          type: "error",
          title: "Couldn't update favourites",
          description: isAuth
            ? "Please sign in to manage favourites."
            : "Something went wrong. Please try again.",
        });
      }
    });
  }

  function openBuyFlow() {
    setStep("verify");
    setVerified(null);
    setSuccessData(null);
    setDrawerOpen(true);
  }

  function handleVerified(data: VerifiedPlayer) {
    setVerified(data);
    setStep("checkout");
  }

  function handleOrderSuccess(result: {
    orderId: string;
    reference: string;
    warning?: boolean;
  }) {
    setSuccessData({ reference: result.reference, warning: result.warning });
    setStep("success");
  }

  function handleDrawerChange(open: boolean) {
    setDrawerOpen(open);
    if (!open) {
      // Reset after close animation
      setTimeout(() => {
        setStep("verify");
        setVerified(null);
        setSuccessData(null);
      }, 250);
    }
  }

  const stepConfig = {
    verify: {
      title: "Verify player",
      description: "Enter the details for the account you're topping up.",
      icon: IconUser,
    },
    checkout: {
      title: "Complete payment",
      description: "Transfer the exact amount and paste your receipt.",
      icon: IconCreditCard,
    },
    success: {
      title: "Order submitted",
      description: "You're all set.",
      icon: IconCheck,
    },
  } as const;

  const CurrentStepIcon = stepConfig[step].icon;
  const currentStepIndex = ["verify", "checkout", "success"].indexOf(step);

  return (
    <>
      <Item
        variant="outline"
        size="sm"
        className="group relative overflow-hidden rounded-xl border-border/60 bg-card shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md hover:shadow-primary/5 focus-within:ring-2 focus-within:ring-primary/20 focus-within:ring-offset-2"
      >
        {/* Subtle gradient overlay on hover */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-primary/[0.03] opacity-0 transition-opacity duration-300 group-hover:opacity-100" />

        <ItemMedia
          variant="image"
          className="relative size-14 shrink-0 overflow-hidden rounded-lg ring-1 ring-border/50"
        >
          {imageUrl ? (
            <Image
              src={`https://shop2topup.com/api/public/img/${imageUrl}?w=128&q=80`}
              alt={product.name}
              width={64}
              height={64}
              quality={90}
              className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="flex size-full items-center justify-center bg-gradient-to-br from-primary/10 to-primary/5 text-lg">
              {icon}
            </div>
          )}
        </ItemMedia>

        <ItemContent className="min-w-0 flex-1 gap-1.5">
          <ItemTitle className="truncate text-sm font-semibold leading-tight text-foreground">
            {product.name}
          </ItemTitle>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {/* Bolder, highlighted price */}
            <span className="inline-flex items-center rounded-md bg-primary/10 px-2 py-0.5 text-base font-bold tabular-nums tracking-tight text-primary">
              {formatPrice(product.sellPriceEtb)}
            </span>
            <br />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary/80 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
              <span
                className={`size-1.5 rounded-full ${isTopup ? "bg-primary" : "bg-red-700"
                  }`}
              />
              {isTopup ? "Direct Top-up" : "Voucher"}
            </span>
          </div>
        </ItemContent>

        <ItemActions className="shrink-0 gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleToggleFavorite}
            disabled={isPendingFavorite}
            aria-label={favorite ? "Remove from favourites" : "Add to favourites"}
            aria-pressed={favorite}
            className="size-8 shrink-0 rounded-full text-muted-foreground transition-all hover:scale-105 hover:bg-primary/10 hover:text-primary active:scale-95 disabled:opacity-60"
          >
            {isPendingFavorite ? (
              <Spinner className="size-4" />
            ) : favorite ? (
              <IconHeartFilled className="size-4 text-primary transition-transform" />
            ) : (
              <IconHeart className="size-4 transition-transform" />
            )}
          </Button>

          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={openBuyFlow}
            className="h-8 gap-1.5 rounded-full px-3 font-medium shadow-sm transition-all hover:shadow-md hover:shadow-primary/20 active:scale-[0.98]"
          >
            <IconShoppingBag className="size-3.5" />
            Buy
          </Button>
        </ItemActions>
      </Item>

      <Drawer open={drawerOpen} onOpenChange={handleDrawerChange}>
        <DrawerContent className="mx-auto flex max-h-[92dvh] w-full flex-col rounded-t-2xl border-t border-border/50 sm:max-h-[85dvh] sm:max-w-lg sm:rounded-2xl sm:border">
          {/* Close button - visible on all sizes */}
          <DrawerClose className="absolute right-4 top-4 z-10 rounded-full p-1.5 text-muted-foreground/60 transition-colors hover:bg-muted hover:text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20">
            <IconX className="size-4" />
            <span className="sr-only">Close</span>
          </DrawerClose>

          {/* Progress indicator */}
          <div className="mx-auto mt-4 flex w-full max-w-md items-center gap-2 px-6 sm:mt-6">
            {(["verify", "checkout", "success"] as const).map((s, i) => (
              <div key={s} className="flex flex-1 items-center gap-2">
                <div
                  className={`flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold transition-all duration-300 ${step === s
                    ? "bg-primary text-primary-foreground shadow-sm shadow-primary/30"
                    : currentStepIndex > i
                      ? "bg-primary/20 text-primary"
                      : "bg-muted text-muted-foreground"
                    }`}
                >
                  {currentStepIndex > i ? (
                    <IconCheck className="size-3" />
                  ) : (
                    i + 1
                  )}
                </div>
                {i < 2 && (
                  <div
                    className={`h-0.5 flex-1 rounded-full transition-colors duration-300 ${currentStepIndex > i ? "bg-primary/40" : "bg-muted"
                      }`}
                  />
                )}
              </div>
            ))}
          </div>

          <DrawerHeader className="space-y-3 px-6 pb-4 pt-4 sm:pt-6">
            <div className="flex flex-col items-center gap-3">
              <div className="flex  size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                <CurrentStepIcon className="size-5 text-primary" />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <DrawerTitle className="text-base font-semibold sm:text-lg">
                  {stepConfig[step].title}
                </DrawerTitle>
                <DrawerDescription className="text-xs sm:text-sm">
                  {stepConfig[step].description}
                </DrawerDescription>
              </div>
            </div>
          </DrawerHeader>

          <div className="flex-1 overflow-y-auto overscroll-contain px-6 pb-6">
            {step === "verify" && (
              <VerificationForm product={product} onVerified={handleVerified} />
            )}
            {step === "checkout" && verified && (
              <Checkout
                product={product}
                verified={verified}
                onSuccess={handleOrderSuccess}
              />
            )}
            {step === "success" && successData && (
              <CheckoutSuccess
                reference={successData.reference}
                warning={successData.warning}
                onClose={() => handleDrawerChange(false)}
              />
            )}
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
