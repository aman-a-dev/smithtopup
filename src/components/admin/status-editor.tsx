"use client";

import { useState, useTransition } from "react";
import { IconPencil } from "@tabler/icons-react";
import {
  updateAdminOrderStatus,
  updateAdminPaymentStatus,
} from "@/actions/admin";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import type { OrderStatus, PaymentStatus } from "@/generated/prisma/enums";
import {
  formatOrderStatus,
  formatPaymentStatus,
} from "@/lib/order-status";

const ORDER_STATUSES: OrderStatus[] = [
  "AWAITING_PAYMENT", "PAID", "PROCESSING", "MANUAL_REVIEW", "COMPLETED",
  "FAILED", "CANCELLED", "REFUNDED", "PARTIALLY_REFUNDED",
];
const PAYMENT_STATUSES: PaymentStatus[] = [
  "PENDING", "VERIFYING", "MANUAL_REVIEW", "VERIFIED", "FAILED",
];

type Props = {
  type: "order" | "payment";
  id: string;
  status: OrderStatus | PaymentStatus;
  onUpdated: () => void;
};

export function AdminStatusEditor({ type, id, status, onUpdated }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, startTransition] = useTransition();
  const statuses = type === "order" ? ORDER_STATUSES : PAYMENT_STATUSES;
  const format = type === "order" ? formatOrderStatus : formatPaymentStatus;

  function update(next: string | null) {
    if (!next || next === status) {
      setOpen(false);
      return;
    }
    startTransition(async () => {
      const result = type === "order"
        ? await updateAdminOrderStatus({ orderId: id, status: next as OrderStatus })
        : await updateAdminPaymentStatus({ paymentId: id, status: next as PaymentStatus });
      if (!result.ok) {
        toast.add({ type: "error", title: "Status update failed", description: result.error });
        return;
      }
      toast.add({ type: "success", title: "Status updated", description: format(next as never) });
      setOpen(false);
      onUpdated();
    });
  }

  return (
    <div className="inline-flex items-center">
      <Select open={open} onOpenChange={setOpen} value={status} onValueChange={update}>
        <SelectTrigger
          size="sm"
          className="h-7 w-7 border-0 bg-transparent p-0 text-muted-foreground hover:bg-muted"
          aria-label={`Edit ${type} status`}
          title={`Edit ${type} status`}
          disabled={busy}
        >
          <IconPencil className="size-3.5" />
        </SelectTrigger>
        <SelectContent align="end">
          {statuses.map((value) => (
            <SelectItem key={value} value={value}>{format(value as never)}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
