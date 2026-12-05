"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getAllPayments,
  getPaymentStatusCounts,
  type AdminPayment,
  type PaymentsFilter,
  type PaymentStatusCounts,
} from "@/actions/admin";
import { PaymentDetailsDialog } from "@/components/admin/payment-details-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  IconChevronLeft,
  IconChevronRight,
  IconEye,
  IconFilterOff,
  IconRefresh,
  IconSearch,
} from "@tabler/icons-react";
import { cn, formatPrice } from "@/lib/utils";
import {
  formatOrderStatus,
  formatPaymentStatus,
  orderStatusClass,
  paymentStatusClass,
} from "@/lib/order-status";

const PAGE_SIZE = 25;

const FILTER_OPTIONS: { value: PaymentsFilter; label: string }[] = [
  { value: "needs_review", label: "Needs review" },
  { value: "all", label: "All statuses" },
  { value: "PENDING", label: "Pending" },
  { value: "VERIFYING", label: "Verifying" },
  { value: "MANUAL_REVIEW", label: "Manual review" },
  { value: "VERIFIED", label: "Verified" },
  { value: "FAILED", label: "Failed" },
];

function Pill({
  className,
  children,
}: {
  className: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium",
        className,
      )}
    >
      {children}
    </span>
  );
}

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState<AdminPayment[] | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [counts, setCounts] = useState<PaymentStatusCounts | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [activeSearch, setActiveSearch] = useState("");
  const [filter, setFilter] = useState<PaymentsFilter>("needs_review");
  const [page, setPage] = useState(1);

  const [selectedPaymentId, setSelectedPaymentId] = useState<string | null>(
    null,
  );
  const [detailsOpen, setDetailsOpen] = useState(false);

  // ── load payments ──────────────────────────────────────────────────────
  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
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
      setError(
        err instanceof Error ? err.message : "Failed to load payments.",
      );
    } finally {
      setLoading(false);
    }
  }, [filter, activeSearch, page]);

  const loadCounts = useCallback(async () => {
    try {
      const result = await getPaymentStatusCounts();
      setCounts(result);
    } catch {
      /* non-critical */
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void loadCounts();
  }, [loadCounts]);

  // Guard against being on a page that no longer exists.
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  useEffect(() => {
    if (!loading && page > totalPages) setPage(1);
  }, [loading, page, totalPages]);

  const onSubmitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveSearch(searchInput.trim());
    setPage(1);
  };

  const onFilterChange = (value: PaymentsFilter) => {
    setFilter(value);
    setPage(1);
  };

  const clearFilters = () => {
    setSearchInput("");
    setActiveSearch("");
    setFilter("needs_review");
    setPage(1);
  };

  const hasActiveFilters = activeSearch.length > 0 || filter !== "needs_review";

  const reloadAll = () => {
    void load();
    void loadCounts();
  };

  const rangeStart = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(page * PAGE_SIZE, total);

  const needsReviewCount =
    counts !== null
      ? counts.PENDING +
      counts.VERIFYING +
      counts.MANUAL_REVIEW +
      counts.FAILED
      : null;

  return (
    <div className="space-y-6 mx-5 my-3">
      {/* header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-semibold">Payments</h1>
          <p className="text-sm text-muted-foreground">
            Receipts awaiting verification and historical payment records.
            Approve or reject payments to unblock their orders.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={reloadAll}
          disabled={loading}
        >
          <IconRefresh className="size-4" />
          Refresh
        </Button>
      </div>

      {/* stat pills */}
      {counts ? (
        <div className="flex flex-wrap gap-2 text-xs">
          {needsReviewCount !== null ? (
            <Pill className="border border-border bg-muted text-foreground">
              Needs review: <span className="ml-1 font-semibold">{needsReviewCount}</span>
            </Pill>
          ) : null}
          <Pill className="border border-border bg-muted text-foreground">
            Pending: <span className="ml-1 font-semibold">{counts.PENDING}</span>
          </Pill>
          <Pill className="border border-border bg-muted text-foreground">
            Verifying:{" "}
            <span className="ml-1 font-semibold">{counts.VERIFYING}</span>
          </Pill>
          <Pill className="border border-border bg-muted text-foreground">
            Manual review:{" "}
            <span className="ml-1 font-semibold">{counts.MANUAL_REVIEW}</span>
          </Pill>
          <Pill className="bg-primary text-primary-foreground">
            Verified:{" "}
            <span className="ml-1 font-semibold">{counts.VERIFIED}</span>
          </Pill>
          <Pill className="bg-destructive text-destructive-foreground">
            Failed: <span className="ml-1 font-semibold">{counts.FAILED}</span>
          </Pill>
        </div>
      ) : null}

      {/* search + filter */}
      <form
        onSubmit={onSubmitSearch}
        className="flex flex-col gap-2 lg:flex-row"
      >
        <div className="relative flex-1">
          <IconSearch className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by receipt, order reference, or customer"
            className="pl-9"
            aria-label="Search payments"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filter}
            onChange={(e) =>
              onFilterChange(e.target.value as PaymentsFilter)
            }
            className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
            aria-label="Filter by status"
          >
            {FILTER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          {hasActiveFilters ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clearFilters}
            >
              <IconFilterOff className="size-4" />
              Clear
            </Button>
          ) : null}

          <Button type="submit" disabled={loading}>
            Search
          </Button>
        </div>
      </form>

      {/* loading */}
      {loading && (
        <div className="space-y-3">
          <Skeleton className="h-10 w-full" />
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      )}

      {/* error */}
      {!loading && error && (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Couldn&apos;t load payments</EmptyTitle>
            <EmptyDescription>{error}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={reloadAll}>
              <IconRefresh className="size-4" />
              Retry
            </Button>
          </EmptyContent>
        </Empty>
      )}

      {/* empty */}
      {!loading && !error && payments && payments.length === 0 && (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No payments found</EmptyTitle>
            <EmptyDescription>
              {hasActiveFilters
                ? "No payments match the current filters."
                : "Nothing needs review right now."}
            </EmptyDescription>
          </EmptyHeader>
          {hasActiveFilters ? (
            <EmptyContent>
              <Button variant="outline" onClick={clearFilters}>
                <IconFilterOff className="size-4" />
                Clear filters
              </Button>
            </EmptyContent>
          ) : null}
        </Empty>
      )}

      {/* data */}
      {!loading && !error && payments && payments.length > 0 && (
        <>
          <div className="overflow-hidden rounded-xl border bg-card">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Receipt</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Order</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Verification</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead className="w-16 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payments.map((payment) => {
                    const verification = payment.verifiedAt
                      ? {
                        kind: "verified" as const,
                        label: `Verified ${new Date(
                          payment.verifiedAt,
                        ).toLocaleDateString()}`,
                        className:
                          "text-emerald-600 dark:text-emerald-400",
                      }
                      : payment.failureReason
                        ? {
                          kind: "failed" as const,
                          label: payment.failureReason,
                          className: "text-destructive",
                        }
                        : {
                          kind: "none" as const,
                          label: "—",
                          className: "text-muted-foreground",
                        };

                    return (
                      <TableRow key={payment.id}>
                        {/* Receipt + attempts */}
                        <TableCell>
                          <div className="flex min-w-0 flex-col">
                            <span className="truncate font-mono text-xs font-medium">
                              {payment.receiptReference}
                            </span>
                            <span className="text-[10px] text-muted-foreground">
                              {payment.verificationAttempts}{" "}
                              {payment.verificationAttempts === 1
                                ? "attempt"
                                : "attempts"}
                            </span>
                          </div>
                        </TableCell>

                        {/* Customer */}
                        <TableCell>
                          <div className="flex min-w-0 flex-col">
                            <span className="truncate font-medium">
                              {payment.order.user.name ?? "Unnamed"}
                            </span>
                            <span className="truncate text-xs text-muted-foreground">
                              {payment.order.user.username
                                ? `@${payment.order.user.username}`
                                : `TG: ${payment.order.user.telegramId}`}
                            </span>
                          </div>
                        </TableCell>

                        {/* Order ref + status pill */}
                        <TableCell>
                          <div className="flex min-w-0 flex-col gap-1">
                            <span className="truncate font-mono text-xs">
                              {payment.order.reference}
                            </span>
                            <Pill
                              className={orderStatusClass(payment.order.status)}
                            >
                              {formatOrderStatus(payment.order.status)}
                            </Pill>
                          </div>
                        </TableCell>

                        {/* Amount */}
                        <TableCell className="whitespace-nowrap text-right font-medium tabular-nums">
                          {formatPrice(payment.amountEtb)}
                        </TableCell>

                        {/* Payment status */}
                        <TableCell>
                          <Pill className={paymentStatusClass(payment.status)}>
                            {formatPaymentStatus(payment.status)}
                          </Pill>
                        </TableCell>

                        {/* Verification result */}
                        <TableCell className="max-w-[14rem]">
                          <div
                            className={cn(
                              "truncate text-xs",
                              verification.className,
                            )}
                            title={
                              verification.kind === "failed"
                                ? verification.label
                                : undefined
                            }
                          >
                            {verification.kind === "failed"
                              ? `⚠ ${verification.label}`
                              : verification.label}
                          </div>
                        </TableCell>

                        {/* Created */}
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {new Date(payment.createdAt).toLocaleDateString()}
                        </TableCell>

                        {/* Actions */}
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => {
                              setSelectedPaymentId(payment.id);
                              setDetailsOpen(true);
                            }}
                            aria-label={`View payment ${payment.receiptReference}`}
                          >
                            <IconEye className="size-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>

          {/* pagination */}
          <div className="flex flex-col items-center justify-between gap-3 text-sm sm:flex-row">
            <span className="text-muted-foreground">
              Showing {rangeStart}–{rangeEnd} of {total}
            </span>
            {totalPages > 1 ? (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <IconChevronLeft className="size-4" />
                  Prev
                </Button>
                <span className="text-muted-foreground">
                  Page {page} of {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                  <IconChevronRight className="size-4" />
                </Button>
              </div>
            ) : null}
          </div>
        </>
      )}
      <PaymentDetailsDialog
        paymentId={selectedPaymentId}
        open={detailsOpen}
        onOpenChange={(next: boolean) => {   // ← was: (next)
          setDetailsOpen(next);
          if (!next) setSelectedPaymentId(null);
        }}
        onUpdated={reloadAll}
      />
    </div>
  );
}