"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import {
  IconHeart,
  IconHeartFilled,
  IconShoppingBag,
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

  return (
    <>
      <Item
        variant="outline"
        size="sm"
        className="group transition-colors hover:bg-muted/50"
      >
        <ItemMedia variant="image">
          {imageUrl ? (
            <Image
              src={`https://shop2topup.com/api/public/img/${imageUrl}?w=128&q=80`}
              alt={product.name}
              width={64}
              height={64}
              quality={90}
              className="size-full object-cover"
            />
          ) : (
            <div className="flex size-full items-center justify-center bg-secondary text-lg">
              {icon}
            </div>
          )}
        </ItemMedia>

        <ItemContent>
          <ItemTitle>{product.name}</ItemTitle>
          <ItemDescription>
            {formatPrice(product.sellPriceEtb)} •{" "}
            {product.productType === "TOPUP" ? "Direct Top-up" : "Voucher"}
          </ItemDescription>
        </ItemContent>

        <ItemActions>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleToggleFavorite}
            disabled={isPendingFavorite}
            aria-label={favorite ? "Remove from favourites" : "Add to favourites"}
            aria-pressed={favorite}
            className="shrink-0"
          >
            {isPendingFavorite ? (
              <Spinner className="size-4" />
            ) : favorite ? (
              <IconHeartFilled className="size-4 text-destructive" />
            ) : (
              <IconHeart className="size-4" />
            )}
          </Button>

          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={openBuyFlow}
          >
            <IconShoppingBag className="size-4" />
            Buy
          </Button>
        </ItemActions>
      </Item>

      <Drawer open={drawerOpen} onOpenChange={handleDrawerChange}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>
              {step === "verify"
                ? "Verify player"
                : step === "checkout"
                  ? "Complete payment"
                  : "Order submitted"}
            </DrawerTitle>
            <DrawerDescription>
              {step === "verify"
                ? "Enter the details for the account you're topping up."
                : step === "checkout"
                  ? "Transfer the exact amount and paste your receipt."
                  : "You're all set."}
            </DrawerDescription>
          </DrawerHeader>

          <div className="flex-1 overflow-y-auto overscroll-contain">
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