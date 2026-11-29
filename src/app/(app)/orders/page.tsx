import { Suspense } from "react";
import Link from "next/link";
import { IconReceipt } from "@tabler/icons-react";

import { getUserOrders } from "@/actions/user";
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
        <h1 className="text-2xl font-semibold tracking-tight">My Orders</h1>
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

  try {
    orders = await getUserOrders();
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

  if (orders.length === 0) {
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

  return (
    <ul className="space-y-3">
      {orders.map((order) => (
        <li key={order.id}>
          <OrderCard order={order} />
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
          <OrderCardSkeleton />
        </li>
      ))}
    </ul>
  );
}