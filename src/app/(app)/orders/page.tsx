import { Suspense } from "react";
import Link from "next/link";
import { IconReceipt } from "@tabler/icons-react";

import { getUserOrders } from "@/actions/user";
import { getUserManualOrders } from "@/actions/manual";
import { ManualOrderCard, ManualOrderCardSkeleton } from "@/components/blocks/manual-order-card";
import { OrderCard, OrderCardSkeleton } from "@/components/blocks/order-card";
import { buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

export const metadata = {
  title: "My Orders",
  description: "Track your recent purchases and order status.",
};

export default function OrdersPage() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 pt-6 pb-24">
      <header className="space-y-1">
        <h1 className="font-heading text-xl font-extrabold tracking-tight sm:text-2xl">My Orders</h1>
        <p className="text-sm text-muted-foreground">
          Track your recent purchases.
        </p>
      </header>

      <Suspense fallback={<OrdersSkeleton />}>
        <OrdersList />
      </Suspense>
    </div>
  );
}

async function OrdersList() {
  let orders: Awaited<ReturnType<typeof getUserOrders>>;

  let manualOrders: Awaited<ReturnType<typeof getUserManualOrders>> = [];
  try {
    orders = await getUserOrders();
    try { manualOrders = await getUserManualOrders(); } catch { manualOrders = []; }
  } catch (error) {
    const unauthorized =
      error instanceof Error && error.message === "UNAUTHORIZED";

    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <IconReceipt />
          </EmptyMedia>
          <EmptyTitle>
            {unauthorized ? "Sign in required" : "Couldn't load orders"}
          </EmptyTitle>
          <EmptyDescription>
            {unauthorized
              ? "Please sign in to view your orders."
              : "Something went wrong. Please try again later."}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  if (orders.length === 0 && manualOrders.length === 0) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <IconReceipt />
          </EmptyMedia>
          <EmptyTitle>No orders yet</EmptyTitle>
          <EmptyDescription>
            Your purchases will appear here once you place an order.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Link href="/" className={buttonVariants()}>
            Browse products
          </Link>
        </EmptyContent>
      </Empty>
    );
  }

  const combined = [
    ...orders.map((order) => ({ kind: "order" as const, at: new Date(order.createdAt).getTime(), order })),
    ...manualOrders.map((order) => ({ kind: "manual" as const, at: new Date(order.createdAt).getTime(), order })),
  ].sort((a, b) => b.at - a.at);

  return (
    <ul className="space-y-3">
      {combined.map((entry) => (
        <li key={`${entry.kind}-${entry.order.id}`}>
          {entry.kind === "manual" ? <ManualOrderCard order={entry.order as never} /> : <OrderCard order={entry.order as never} />}
        </li>
      ))}
    </ul>
  );
}

function OrdersSkeleton() {
  return (
    <ul className="space-y-3" aria-hidden>
      {Array.from({ length: 3 }).map((_, i) => (
        <li key={i}>
          {i === 1 ? <ManualOrderCardSkeleton /> : <OrderCardSkeleton />}
        </li>
      ))}
    </ul>
  );
}