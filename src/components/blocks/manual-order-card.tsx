"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { IconCopy, IconHandClick, IconTrash } from "@tabler/icons-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { ManualPendingActions } from "@/components/blocks/manual-pending-actions";
import { formatManualOrderStatus, manualOrderStatusClass } from "@/lib/order-status";
import { cn, formatPrice } from "@/lib/utils";

export type ManualOrderLike = {
  id: string; reference: string; productName: string; quantity: number;
  totalAmountEtb: number | string; status: "AWAITING_PAYMENT" | "PAID" | "PROCESSING" | "COMPLETED" | "FAILED" | "REFUNDED";
  email?: string | null; username?: string | null; createdAt: string | Date;
  manualProduct?: { id: string; name: string; imageUrl?: string | null; icon?: string | null } | null;
  payment?: { id: string } | null;
};

export function ManualOrderCard({ order }: { order: ManualOrderLike }) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const shortRef = order.reference.slice(-8).toUpperCase();
  const dateLabel = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(new Date(order.createdAt));

  function copyRef() {
    navigator.clipboard?.writeText(order.reference).then(
      () => toast.add({ type: "success", title: "Reference copied" }),
      () => toast.add({ type: "error", title: "Couldn't copy" }),
    );
  }

  function cancel() {
    startTransition(async () => {
      const { deleteAwaitingManualOrder } = await import("@/actions/manual");
      const r = await deleteAwaitingManualOrder(order.id);
      if (!r.ok) toast.add({ type: "error", title: "Couldn't cancel", description: r.error });
      else { toast.add({ type: "success", title: "Order cancelled" }); router.refresh(); }
    });
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <CardTitle className="flex items-center gap-1.5 text-base font-semibold">
              <IconHandClick aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              <span className="truncate">{order.productName}</span>
            </CardTitle>
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <span className="font-mono">#{shortRef}</span> · {dateLabel} · Manual fulfilment
              <button type="button" onClick={copyRef} aria-label="Copy reference" className="inline-flex rounded p-0.5 hover:bg-muted"><IconCopy className="size-3.5" /></button>
            </p>
          </div>
          <span className={cn("inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium", manualOrderStatusClass(order.status))}>
            {formatManualOrderStatus(order.status)}
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 pt-0">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="text-muted-foreground">Quantity × {order.quantity}</span>
          <span className="font-semibold tabular-nums">{formatPrice(order.totalAmountEtb)}</span>
        </div>
        {(order.email || order.username) ? (
          <p className="truncate text-xs text-muted-foreground">
            {order.email ? `Email: ${order.email}` : ""}{order.email && order.username ? " · " : ""}{order.username ? `Username: ${order.username}` : ""}
          </p>
        ) : null}
        {order.status === "AWAITING_PAYMENT" && !order.payment ? (
          <>
            <Separator />
            <div className="flex flex-wrap gap-2">
              <ManualPendingActions orderId={order.id} reference={order.reference} totalAmountEtb={order.totalAmountEtb} />
              <Button size="sm" variant="outline" onClick={cancel} disabled={busy}><IconTrash className="size-4" /> Cancel</Button>
            </div>
          </>
        ) : order.status === "PAID" || order.status === "PROCESSING" ? (
          <p className="text-xs text-muted-foreground">Payment received — we&apos;re preparing your manual order and will update you in Telegram.</p>
        ) : order.status === "COMPLETED" ? (
          <p className="text-xs text-muted-foreground">Completed. Check Telegram for delivery details.</p>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function ManualOrderCardSkeleton() {
  return (
    <div className="rounded-xl border p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="space-y-2"><Skeleton className="h-4 w-32" /><Skeleton className="h-3 w-40" /></div>
        <Skeleton className="h-5 w-20 rounded-full" />
      </div>
      <Skeleton className="h-4 w-24" />
    </div>
  );
}
