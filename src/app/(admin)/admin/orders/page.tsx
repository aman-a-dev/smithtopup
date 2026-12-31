"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getAllOrders,
  deleteOrder,
  type AdminOrder,
  type AdminOrderItem,
} from "@/actions/admin";
import { OrderDetailsDialog } from "@/components/admin/order-details-dialog";
import { AdminStatusEditor } from "@/components/admin/status-editor";
import { CopyValue } from "@/components/admin/copy-value";
import { RelationDialog } from "@/components/admin/relation-dialog";
import { DeleteButton } from "@/components/admin/delete-button";
import { RetryTopupButton } from "@/components/admin/retry-topup-button";
import { OrderStatusBadge, PaymentStatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle,
} from "@/components/ui/empty";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  IconChevronLeft, IconChevronRight, IconEye, IconFilterOff,
  IconRefresh, IconSearch, IconList, IconCreditCard,
} from "@tabler/icons-react";
import { formatPrice } from "@/lib/utils";
import type { OrderStatus } from "@/generated/prisma/enums";
import { formatOrderStatus } from "@/lib/order-status";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const PAGE_SIZE = 50;
const ORDER_STATUS_OPTIONS: OrderStatus[] = [
  "AWAITING_PAYMENT", "PAID", "PROCESSING", "MANUAL_REVIEW", "COMPLETED",
  "FAILED", "CANCELLED", "REFUNDED", "PARTIALLY_REFUNDED",
];

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminOrder[] | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [activeSearch, setActiveSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<OrderStatus | "">("");
  const [page, setPage] = useState(1);

  const [selectedOrder, setSelectedOrder] = useState<AdminOrder | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [itemsOrder, setItemsOrder] = useState<AdminOrder | null>(null);
  const [paymentOrder, setPaymentOrder] = useState<AdminOrder | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const result = await getAllOrders({
        search: activeSearch || undefined,
        status: statusFilter || undefined,
        limit: PAGE_SIZE,
        offset: (page - 1) * PAGE_SIZE,
      });
      setOrders(result.orders);
      setTotal(result.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load orders.");
    } finally { setLoading(false); }
  }, [activeSearch, statusFilter, page]);

  useEffect(() => { void load(); }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  useEffect(() => { if (!loading && page > totalPages) setPage(1); }, [loading, page, totalPages]);

  const onSubmitSearch = (e: React.FormEvent) => {
    e.preventDefault(); setActiveSearch(searchInput.trim()); setPage(1);
  };
  const clearFilters = () => {
    setSearchInput(""); setActiveSearch(""); setStatusFilter(""); setPage(1);
  };
  const hasActiveFilters = activeSearch.length > 0 || statusFilter.length > 0;
  const rangeStart = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(page * PAGE_SIZE, total);

  return (
    <div className="space-y-6 mx-5 my-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl font-extrabold sm:text-2xl">Orders</h1>
          <p className="text-sm text-muted-foreground">
            Every order with all scalar fields. Open relations via the buttons on each row.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          <IconRefresh className="size-4" /> Refresh
        </Button>
      </div>

      <form onSubmit={onSubmitSearch} className="flex flex-col gap-2 lg:flex-row">
        <div className="relative flex-1">
          <IconSearch className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={searchInput} onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search reference, name, username, or Telegram ID" className="pl-9" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value as OrderStatus | ""); setPage(1); }}
            className="h-9 rounded-md border border-input bg-background px-2 text-sm">
            <option value="">All statuses</option>
            {ORDER_STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>{formatOrderStatus(s)}</option>
            ))}
          </select>
          {hasActiveFilters ? (
            <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
              <IconFilterOff className="size-4" /> Clear
            </Button>
          ) : null}
          <Button type="submit" disabled={loading}>Search</Button>
        </div>
      </form>

      {loading && (
        <div className="space-y-3">
          <Skeleton className="h-10 w-full" />
          {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
        </div>
      )}

      {!loading && error && (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Couldn&apos;t load orders</EmptyTitle>
            <EmptyDescription>{error}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => void load()}>
              <IconRefresh className="size-4" /> Retry
            </Button>
          </EmptyContent>
        </Empty>
      )}

      {!loading && !error && orders && orders.length === 0 && (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No orders found</EmptyTitle>
            <EmptyDescription>
              {hasActiveFilters ? "No orders match the current filters." : "No orders yet."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      {!loading && !error && orders && orders.length > 0 && (
        <>
          <div className="overflow-x-auto rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>id</TableHead>
                  <TableHead>reference</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>status</TableHead>
                  <TableHead className="text-right">totalAmountEtb</TableHead>
                  <TableHead>createdAt</TableHead>
                  <TableHead>updatedAt</TableHead>
                  <TableHead className="text-right">Relations</TableHead>
                  <TableHead className="w-40 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell className="font-mono text-[10px] text-muted-foreground"><span className="inline-flex items-center gap-1">{order.id.slice(-8)}<CopyValue value={order.id} label="Copy order ID" /></span></TableCell>
                    <TableCell className="font-mono text-xs font-medium">{order.reference}</TableCell>
                    <TableCell className="min-w-44">
                      <div className="flex items-center gap-2">
                        <Avatar className="size-8 shrink-0">
                          {order.user.avatar ? <AvatarImage src={order.user.avatar} alt={order.user.name ?? "Customer"} referrerPolicy="no-referrer" /> : null}
                          <AvatarFallback>{(order.user.name ?? order.user.username ?? order.user.telegramId).slice(0, 2).toUpperCase()}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <span className="block max-w-32 truncate font-medium">{order.user.name ?? "Unnamed user"}</span>
                          <span className="block max-w-32 truncate text-xs text-muted-foreground">{order.user.username ? `@${order.user.username}` : `TG ${order.user.telegramId}`}</span>
                        </div>
                        <CopyValue value={order.userId} label="Copy user ID" />
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="inline-flex items-center gap-1">
                        <OrderStatusBadge status={order.status} />
                        <AdminStatusEditor type="order" id={order.id} status={order.status} onUpdated={() => void load()} />
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{formatPrice(order.totalAmountEtb)}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{new Date(order.createdAt).toLocaleString()}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{new Date(order.updatedAt).toLocaleString()}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button variant="ghost" size="icon-sm" onClick={() => setItemsOrder(order)} aria-label="View items">
                          <IconList className="size-4" />
                        </Button>
                        <Button variant="ghost" size="icon-sm" onClick={() => setPaymentOrder(order)} aria-label="View payment" disabled={!order.payment}>
                          <IconCreditCard className="size-4" />
                        </Button>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <RetryTopupButton order={order} onUpdated={() => void load()} />
                        <Button variant="ghost" size="icon-sm" onClick={() => { setSelectedOrder(order); setDetailsOpen(true); }} aria-label={`View ${order.reference}`}>
                          <IconEye className="size-4" />
                        </Button>
                        <DeleteButton
                          label={`order ${order.reference}`}
                          description="This will delete the order, its items and payment."
                          onDelete={() => deleteOrder(order.id)}
                          onDeleted={load}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="flex flex-col items-center justify-between gap-3 text-sm sm:flex-row">
            <span className="text-muted-foreground">Showing {rangeStart}–{rangeEnd} of {total}</span>
            {totalPages > 1 ? (
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={page === 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                  <IconChevronLeft className="size-4" /> Prev
                </Button>
                <span className="text-muted-foreground">Page {page} of {totalPages}</span>
                <Button variant="outline" size="sm" disabled={page >= totalPages || loading} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
                  Next <IconChevronRight className="size-4" />
                </Button>
              </div>
            ) : null}
          </div>
        </>
      )}

      <OrderDetailsDialog order={selectedOrder} open={detailsOpen}
        onOpenChange={(next) => { setDetailsOpen(next); if (!next) setSelectedOrder(null); }} />

      <RelationDialog<AdminOrderItem>
        open={!!itemsOrder}
        onOpenChange={(next) => { if (!next) setItemsOrder(null); }}
        title={`Items · ${itemsOrder?.reference ?? ""}`}
        description="Every OrderItem snapshot for this order."
        columns={[
          { key: "name", header: "Product", render: (r) => r.productName },
          { key: "qty", header: "Qty", align: "right", render: (r) => r.quantity },
          { key: "unit", header: "Unit ETB", align: "right", render: (r) => formatPrice(r.unitPriceEtb) },
          { key: "provider", header: "Provider status", render: (r) => r.providerStatus ?? "—" },
          { key: "charged", header: "Charged USD", align: "right", render: (r) => r.providerChargedUsd ?? "—" },
        ]}
        rows={itemsOrder?.items ?? null}
        emptyMessage="This order has no items."
      />

      <RelationDialog<NonNullable<AdminOrder["payment"]>>
        open={!!paymentOrder}
        onOpenChange={(next) => { if (!next) setPaymentOrder(null); }}
        title={`Payment · ${paymentOrder?.reference ?? ""}`}
        description="Linked payment record."
        columns={[
          { key: "status", header: "Status", render: (r) => <PaymentStatusBadge status={r.status} /> },
          { key: "amount", header: "Amount ETB", align: "right", render: (r) => formatPrice(r.amountEtb) },
          { key: "verified", header: "Verified at", render: (r) => r.verifiedAt ? new Date(r.verifiedAt).toLocaleString() : "—" },
        ]}
        rows={paymentOrder?.payment ? [paymentOrder.payment] : null}
        emptyMessage="No payment attached."
      />
    </div>
  );
}
