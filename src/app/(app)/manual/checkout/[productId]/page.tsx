import Link from "next/link";
import { notFound } from "next/navigation";
import { IconChevronLeft } from "@tabler/icons-react";
import { getManualProductById } from "@/actions/manual";
import { ManualCheckout } from "@/components/blocks/manual-checkout";
import { buttonVariants } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function ManualCheckoutPage({ params }: { params: Promise<{ productId: string }> }) {
  const { productId } = await params;
  const product = await getManualProductById(productId);
  if (!product) notFound();
  const backHref = product.parentId ? `/manual/${product.parentId}` : "/";
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 pt-6 pb-24">
      <Link href={backHref} className={buttonVariants({ variant: "ghost", size: "sm" })}><IconChevronLeft className="size-4" /> Back</Link>
      <header className="space-y-1">
        <h1 className="font-heading text-xl font-extrabold tracking-tight sm:text-2xl">Manual checkout</h1>
        <p className="text-sm text-muted-foreground">Enter your details, pay, and we&apos;ll fulfil this manually.</p>
      </header>
      <ManualCheckout product={product as never} />
    </div>
  );
}
