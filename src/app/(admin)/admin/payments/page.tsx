"use client";

import Image from "next/image";

import { useCallback, useEffect, useState } from "react";
import {
  getAllPayments,
  getPaymentStatusCounts,
  deletePayment,
  type AdminPayment,
  type PaymentsFilter,
  type PaymentStatusCounts,
} from "@/actions/admin";
import { PaymentDetailsDialog } from "@/components/admin/payment-details-dialog";
import { AdminStatusEditor } from "@/components/admin/status-editor";
import { CopyValue } from "@/components/admin/copy-value";
import { RelationDialog } from "@/components/admin/relation-dialog";
import { DeleteButton } from "@/components/admin/delete-button";
import { OrderStatusBadge, PaymentStatusBadge } from "@/components/ui/badge";
import { Badge } from "@/components/ui/badge";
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
  IconRefresh, IconSearch, IconReceipt,
} from "@tabler/icons-react";
import { formatPrice } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const PAGE_SIZE = 50;
const FILTER_OPTIONS: { value: PaymentsFilter; label: string }[] = [
  { value: "needs_review", label: "Needs review" },
  { value: "all", label: "All statuses" },
  { value: "PENDING", label: "Pending" },
  { value: "VERIFYING", label: "Verifying" },
  { value: "MANUAL_REVIEW", label: "Manual review" },
  { value: "VERIFIED", label: "Verified" },
  { value: "FAILED", label: "Failed" },
];

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState<AdminPayment[] | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [counts, setCounts] = useState<PaymentStatusCounts | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [activeSearch, setActiveSearch] = useState("");
  const [filter, setFilter] = useState<PaymentsFilter>("all");
  const [page, setPage] = useState(1);
  const [selectedPaymentId, setSelectedPaymentId] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [orderPayment, setOrderPayment] = useState<AdminPayment | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const result = await getAllPayments({
        filter,
        search: activeSearch || undefined,
        limit: PAGE_SIZE,
        offset: (page - 1) * PAGE_SIZE,
      });
      setPayments(result.payments);
      setTotal(result.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load payments.");
    } finally { setLoading(false); }
  }, [filter, activeSearch, page]);

  const loadCounts = useCallback(async () => {
    try { setCounts(await getPaymentStatusCounts()); } catch { /* non-critical */ }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { void loadCounts(); }, [loadCounts]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  useEffect(() => { if (!loading && page > totalPages) setPage(1); }, [loading, page, totalPages]);

  const onSubmitSearch = (e: React.FormEvent) => {
    e.preventDefault(); setActiveSearch(searchInput.trim()); setPage(1);
  };
  const clearFilters = () => {
    setSearchInput(""); setActiveSearch(""); setFilter("needs_review"); setPage(1);
  };
  const reloadAll = () => { void load(); void loadCounts(); };
  const hasActiveFilters = activeSearch.length > 0 || filter !== "needs_review";
  const rangeStart = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(page * PAGE_SIZE, total);

  const needsReviewCount = counts
    ? counts.PENDING + counts.VERIFYING + counts.MANUAL_REVIEW + counts.FAILED
    : null;

  return (
    <div className="space-y-6 mx-5 my-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl font-extrabold sm:text-2xl">Payments</h1>
          <p className="text-sm text-muted-foreground">
            Every payment with all scalar fields. Open the linked order via the row action.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={reloadAll} disabled={loading}>
          <IconRefresh className="size-4" /> Refresh
        </Button>
      </div>

      {counts ? (
        <div className="flex flex-wrap gap-2 text-xs">
          {needsReviewCount !== null ? (
            <Badge variant="secondary">Needs review: <span className="font-semibold">{needsReviewCount}</span></Badge>
          ) : null}
          <Badge variant="secondary">Pending: <span className="font-semibold">{counts.PENDING}</span></Badge>
          <Badge variant="secondary">Verifying: <span className="font-semibold">{counts.VERIFYING}</span></Badge>
          <Badge variant="secondary">Manual review: <span className="font-semibold">{counts.MANUAL_REVIEW}</span></Badge>
          <Badge variant="default">Verified: <span className="font-semibold">{counts.VERIFIED}</span></Badge>
          <Badge variant="destructive">Failed: <span className="font-semibold">{counts.FAILED}</span></Badge>
        </div>
      ) : null}

      <form onSubmit={onSubmitSearch} className="flex flex-col gap-2 lg:flex-row">
        <div className="relative flex-1">
          <IconSearch className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={searchInput} onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search receipt, order reference, or customer" className="pl-9" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={filter} onChange={(e) => { setFilter(e.target.value as PaymentsFilter); setPage(1); }}
            className="h-9 rounded-md border border-input bg-background px-2 text-sm">
            {FILTER_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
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
            <EmptyTitle>Couldn&apos;t load payments</EmptyTitle>
            <EmptyDescription>{error}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={reloadAll}><IconRefresh className="size-4" /> Retry</Button>
          </EmptyContent>
        </Empty>
      )}

      {!loading && !error && payments && payments.length === 0 && (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No payments found</EmptyTitle>
            <EmptyDescription>
              {hasActiveFilters ? "No payments match the current filters." : "Nothing needs review right now."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      {!loading && !error && payments && payments.length > 0 && (
        <>
          <div className="overflow-x-auto rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>id</TableHead>
                  <TableHead>receiptReference</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>orderId</TableHead>
                  <TableHead className="text-right">amountEtb</TableHead>
                  <TableHead>paymentProvider</TableHead>
                  <TableHead>status</TableHead>
                  <TableHead className="text-right">verificationAttempts</TableHead>
                  <TableHead>verifiedAt</TableHead>
                  <TableHead>failureReason</TableHead>
                  <TableHead>createdAt</TableHead>
                  <TableHead>updatedAt</TableHead>
                  <TableHead className="text-right">Relations</TableHead>
                  <TableHead className="w-24 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payments.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono text-[10px] text-muted-foreground"><span className="inline-flex items-center gap-1">{p.id.slice(-8)}<CopyValue value={p.id} label="Copy payment ID" /></span></TableCell>
                    <TableCell className="font-mono text-xs font-medium">{p.receiptReference}</TableCell>
                    <TableCell className="min-w-40">
                      {(() => {
                        const user = p.order?.user ?? p.manualOrder?.user;
                        if (!user) return "—";
                        const title = user.name ?? (user.username ? `@${user.username}` : user.telegramId);
                        return <div className="flex items-center gap-2">
                          <Avatar className="size-8 shrink-0">
                            {user.avatar ? <AvatarImage src={user.avatar} alt={title} referrerPolicy="no-referrer" /> : null}
                            <AvatarFallback>{title.slice(0, 2).toUpperCase()}</AvatarFallback>
                          </Avatar>
                          <div className="min-w-0"><span className="block max-w-32 truncate font-medium">{user.name ?? "Unnamed user"}</span><span className="block max-w-32 truncate text-xs text-muted-foreground">{user.username ? `@${user.username}` : `TG ${user.telegramId}`}</span></div>
                        </div>;
                      })()}
                    </TableCell>
                    <TableCell className="font-mono text-[10px] text-muted-foreground"><span className="inline-flex items-center gap-1">{(p.order?.id ?? p.manualOrder?.id ?? "—").slice(-8)}<CopyValue value={p.order?.id ?? p.manualOrder?.id ?? ""} label="Copy order ID" /></span>{p.kind === "manual" ? <Badge variant="secondary" className="ml-1">Manual</Badge> : null}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{formatPrice(p.amountEtb)}</TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-2 whitespace-nowrap text-xs">
                        <Image width={20} height={20} className="size-5 rounded object-contain" alt="" src={p.paymentProvider === "TELEBIRR" ? "/telebirr.png" : p.paymentProvider === "KAAFIBIRR" ? "/kaafi.png" : "/coopay.png"} />
                        {p.paymentProvider}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="inline-flex items-center gap-1">
                        <PaymentStatusBadge status={p.status} />
                        <AdminStatusEditor type="payment" id={p.id} status={p.status} onUpdated={reloadAll} />
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{p.verificationAttempts}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{p.verifiedAt ? new Date(p.verifiedAt).toLocaleString() : "—"}</TableCell>
                    <TableCell className="max-w-40 truncate text-xs text-muted-foreground">{p.failureReason ?? "—"}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{new Date(p.createdAt).toLocaleString()}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{new Date(p.updatedAt).toLocaleString()}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon-sm" onClick={() => setOrderPayment(p)} aria-label="View linked order">
                        <IconReceipt className="size-4" />
                      </Button>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button variant="ghost" size="icon-sm" onClick={() => { setSelectedPaymentId(p.id); setDetailsOpen(true); }} aria-label={`View ${p.receiptReference}`}>
                          <IconEye className="size-4" />
                        </Button>
                        <DeleteButton
                          label={`payment ${p.receiptReference}`}
                          description="This removes the payment record. The order stays."
                          onDelete={() => deletePayment(p.id)}
                          onDeleted={reloadAll}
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

      <PaymentDetailsDialog paymentId={selectedPaymentId} open={detailsOpen}
        onOpenChange={(next) => { setDetailsOpen(next); if (!next) setSelectedPaymentId(null); }}
        onUpdated={reloadAll} />

      {orderPayment?.order ? (
        <RelationDialog<NonNullable<AdminPayment["order"]>>
          open={!!orderPayment}
          onOpenChange={(next) => { if (!next) setOrderPayment(null); }}
          title={`Linked order · ${orderPayment.order.reference}`}
          description="The order this payment belongs to."
          columns={[
            { key: "reference", header: "Reference", render: (r) => r.reference },
            { key: "status", header: "Status", render: (r) => <OrderStatusBadge status={r.status} /> },
            { key: "total", header: "Total ETB", align: "right", render: (r) => formatPrice(r.totalAmountEtb) },
          ]}
          rows={orderPayment ? [orderPayment.order] : null}
          emptyMessage="No linked order."
        />
      ) : (
        <RelationDialog<{ reference: string; productName: string; totalAmountEtb: number }>
          open={!!orderPayment}
          onOpenChange={(next) => { if (!next) setOrderPayment(null); }}
          title={`Linked manual order · ${orderPayment?.manualOrder?.reference ?? ""}`}
          description="The manual order this payment belongs to."
          columns={[
            { key: "reference", header: "Reference", render: (r) => r.reference },
            { key: "product", header: "Product", render: (r) => r.productName },
            { key: "total", header: "Total ETB", align: "right", render: (r) => formatPrice(r.totalAmountEtb) },
          ]}
          rows={orderPayment?.manualOrder ? [orderPayment.manualOrder] : null}
          emptyMessage="No linked manual order."
        />
      )}
    </div>
  );
}
