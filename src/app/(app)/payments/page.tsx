import { Suspense } from "react";
import Link from "next/link";
import { IconReceiptRefund } from "@tabler/icons-react";

import { getUserPayments } from "@/actions/user";
import {
  PaymentCard,
  PaymentCardSkeleton,
} from "@/components/blocks/payment-card";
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
  title: "Payments",
  description: "Review your payment receipts and verification status.",
};

export default function PaymentsPage() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 pt-6 pb-24">
      <header className="space-y-1">
        <h1 className="font-heading text-xl font-extrabold tracking-tight sm:text-2xl">Payments</h1>
        <p className="text-sm text-muted-foreground">
          Your receipts and verification status.
        </p>
      </header>

      <Suspense fallback={<PaymentsSkeleton />}>
        <PaymentsList />
      </Suspense>
    </div>
  );
}

async function PaymentsList() {
  let payments: Awaited<ReturnType<typeof getUserPayments>>;

  try {
    payments = await getUserPayments();
  } catch (error) {
    const unauthorized =
      error instanceof Error && error.message === "UNAUTHORIZED";

    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <IconReceiptRefund />
          </EmptyMedia>
          <EmptyTitle>
            {unauthorized ? "Sign in required" : "Couldn't load payments"}
          </EmptyTitle>
          <EmptyDescription>
            {unauthorized
              ? "Please sign in to view your payments."
              : "Something went wrong. Please try again later."}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  if (payments.length === 0) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <IconReceiptRefund />
          </EmptyMedia>
          <EmptyTitle>No payments yet</EmptyTitle>
          <EmptyDescription>
            Receipts from your orders will appear here after you pay.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Link href="/orders" className={buttonVariants()}>
            View orders
          </Link>
        </EmptyContent>
      </Empty>
    );
  }

  return (
    <ul className="space-y-3">
      {payments.map((payment) => (
        <li key={payment.id}>
          <PaymentCard payment={payment} />
        </li>
      ))}
    </ul>
  );
}

function PaymentsSkeleton() {
  return (
    <ul className="space-y-3" aria-hidden>
      {Array.from({ length: 3 }).map((_, i) => (
        <li key={i}>
          <PaymentCardSkeleton />
        </li>
      ))}
    </ul>
  );
}