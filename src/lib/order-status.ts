import type { ManualOrderStatus, OrderStatus, PaymentStatus } from "@/generated/prisma/enums";

function titleCase(value: string): string {
  return value
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function formatOrderStatus(status: OrderStatus): string {
  return titleCase(status);
}

export function formatPaymentStatus(status: PaymentStatus): string {
  return titleCase(status);
}

/** Tailwind classes for an order-status pill. */
export function orderStatusClass(status: OrderStatus): string {
  switch (status) {
    case "PAID":
    case "COMPLETED":
      return "bg-primary text-primary-foreground";
    case "PROCESSING":
      return "bg-secondary text-secondary-foreground";
    case "AWAITING_PAYMENT":
    case "MANUAL_REVIEW":
      return "bg-muted text-foreground border border-border";
    case "FAILED":
    case "CANCELLED":
      return "bg-destructive text-destructive-foreground";
    case "REFUNDED":
    case "PARTIALLY_REFUNDED":
      return "bg-muted text-destructive";
    default:
      return "bg-muted text-muted-foreground";
  }
}

/** Tailwind classes for a payment-status pill. */
export function paymentStatusClass(status: PaymentStatus): string {
  switch (status) {
    case "VERIFIED":
      return "bg-primary text-primary-foreground";
    case "PENDING":
    case "VERIFYING":
      return "bg-muted text-foreground border border-border";
    case "MANUAL_REVIEW":
      return "bg-secondary text-secondary-foreground";
    case "FAILED":
      return "bg-destructive text-destructive-foreground";
    default:
      return "bg-muted text-muted-foreground";
  }
}
export function formatManualOrderStatus(status: ManualOrderStatus): string {
  return titleCase(status);
}

/** Tailwind classes for a manual-order-status pill. */
export function manualOrderStatusClass(status: ManualOrderStatus): string {
  switch (status) {
    case "PAID":
    case "COMPLETED":
      return "bg-primary text-primary-foreground";
    case "PROCESSING":
      return "bg-secondary text-secondary-foreground";
    case "AWAITING_PAYMENT":
      return "bg-muted text-foreground border border-border";
    case "FAILED":
      return "bg-destructive text-destructive-foreground";
    case "REFUNDED":
      return "bg-muted text-destructive";
    default:
      return "bg-muted text-muted-foreground";
  }
}
