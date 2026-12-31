"use client";

import { useCallback, useEffect, useState } from "react";
import { IconChevronLeft, IconChevronRight, IconRefresh, IconSearch } from "@tabler/icons-react";
import { getAdminManualOrders, getManualOrderCounts, updateManualOrderStatus } from "@/actions/admin";
import { CopyValue } from "@/components/admin/copy-value";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { formatManualOrderStatus, manualOrderStatusClass } from "@/lib/order-status";
import { cn, formatPrice } from "@/lib/utils";

type ManualOrderRow = {
  id: string; reference: string; productName: string; quantity: number;
  unitPriceEtb: number | string; totalAmountEtb: number | string;
  status: "AWAITING_PAYMENT" | "PAID" | "PROCESSING" | "COMPLETED" | "FAILED" | "REFUNDED";
  email?: string | null; username?: string | null; password?: string | null; adminNote?: string | null;
  createdAt: string;
  user?: { id: string; avatar?: string | null; name?: string | null; username?: string | null; telegramId?: string } | null;
  payment?: { id: string; status: string; receiptReference?: string } | null;
};

const PAGE_SIZE = 50;
const STATUSES = ["AWAITING_PAYMENT", "PAID", "PROCESSING", "COMPLETED", "FAILED", "REFUNDED"] as const;
// NOTE: "needs_fulfilment" must match ManualOrdersFilter in actions/admin.ts.
// (An earlier "needs_action" value reached Prisma as a status enum and threw.)
const FILTERS = [{ value: "all", label: "All" }, { value: "needs_fulfilment", label: "Needs action" }, ...STATUSES.map((s) => ({ value: s, label: formatManualOrderStatus(s) }))];

export default function ManualOrdersPage() {
  const [rows, setRows] = useState<ManualOrderRow[] | null>(null);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [activeSearch, setActiveSearch] = useState("");
  const [filter, setFilter] = useState<string>("needs_fulfilment");
  const [page, setPage] = useState(1);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [result, c] = await Promise.all([
        getAdminManualOrders({ filter: filter as never, search: activeSearch || undefined, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE }),
        getManualOrderCounts(),
      ]);
      setRows(result.orders as unknown as ManualOrderRow[]);
      setTotal(result.total);
      setCounts(c as Record<string, number>);
    } catch (e) { setError(e instanceof Error ? e.message : "Failed to load manual orders."); }
    finally { setLoading(false); }
  }, [filter, activeSearch, page]);

  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  async function changeStatus(row: ManualOrderRow, status: ManualOrderRow["status"]) {
    if (status === row.status) return;
    setSavingId(row.id);
    try {
      const r = await updateManualOrderStatus({ manualOrderId: row.id, status, adminNote: notes[row.id] || undefined });
      if (!r.ok) toast.add({ type: "error", title: "Couldn't update", description: r.error });
      else { toast.add({ type: "success", title: "Status updated", description: `Customer notified: ${formatManualOrderStatus(status)}` }); await load(); }
    } catch (e) { toast.add({ type: "error", title: "Couldn't update", description: e instanceof Error ? e.message : "Something went wrong." }); }
    finally { setSavingId(null); }
  }

  return (
    <div className="space-y-6 mx-5 my-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl font-extrabold sm:text-2xl">Manual orders</h1>
          <p className="text-sm text-muted-foreground">Fulfil paid manual orders here. The customer gets a bot message on every status change.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}><IconRefresh className="size-4" /> Refresh</Button>
      </div>

      {counts ? (
        <div className="flex flex-wrap gap-2 text-xs">
          {STATUSES.map((s) => (
            <Badge key={s} variant="secondary" className="gap-1">{formatManualOrderStatus(s)}: <span className="font-semibold">{counts[s] ?? 0}</span></Badge>
          ))}
        </div>
      ) : null}

      <form onSubmit={(e) => { e.preventDefault(); setActiveSearch(searchInput.trim()); setPage(1); }} className="flex flex-col gap-2 lg:flex-row">
        <div className="relative flex-1">
          <IconSearch className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search reference, product, or customer" className="pl-9" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={filter} onChange={(e) => { setFilter(e.target.value); setPage(1); }} className="h-9 rounded-md border border-input bg-background px-2 text-sm" aria-label="Filter by status">
            {FILTERS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
          <Button type="submit" disabled={loading}>Search</Button>
        </div>
      </form>

      {loading ? (
        <div className="space-y-3" aria-hidden>{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
      ) : error ? (
        <p className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive" role="alert">{error}</p>
      ) : !rows || rows.length === 0 ? (
        <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No manual orders match.</div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Reference</TableHead><TableHead>Product</TableHead><TableHead>Customer</TableHead>
                  <TableHead>Credentials</TableHead><TableHead className="text-right">Total ETB</TableHead>
                  <TableHead>Status</TableHead><TableHead>Admin note</TableHead><TableHead>Placed</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs"><span className="inline-flex items-center gap-1">{r.reference.slice(-8)}<CopyValue value={r.reference} label="Copy reference" /></span></TableCell>
                    <TableCell className="max-w-44"><span className="block truncate font-medium">{r.productName}</span><span className="text-xs text-muted-foreground">× {r.quantity} · {formatPrice(r.unitPriceEtb)} each</span></TableCell>
                    <TableCell className="min-w-44">
                      {r.user ? <div className="flex items-center gap-2">
                        <Avatar className="size-8 shrink-0">
                          {r.user.avatar ? <AvatarImage src={r.user.avatar} alt={r.user.name ?? "Customer"} referrerPolicy="no-referrer" /> : null}
                          <AvatarFallback>{(r.user.name ?? r.user.username ?? r.user.telegramId ?? "U").slice(0, 2).toUpperCase()}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0"><span className="block max-w-32 truncate font-medium">{r.user.name ?? "Unnamed user"}</span><span className="block max-w-32 truncate text-xs text-muted-foreground">{r.user.username ? `@${r.user.username}` : `TG ${r.user.telegramId}`}</span></div>
                      </div> : "—"}
                    </TableCell>
                    <TableCell className="max-w-52 text-xs">
                      {r.email ? <span className="block truncate">Email: {r.email}</span> : null}
                      {r.username ? <span className="block truncate">Username: {r.username}</span> : null}
                      {r.password ? <span className="inline-flex items-center gap-1">Password: <span className="font-mono">{r.password}</span><CopyValue value={r.password} label="Copy password" /></span> : null}
                      {!r.email && !r.username && !r.password ? <span className="text-muted-foreground">—</span> : null}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{formatPrice(r.totalAmountEtb)}</TableCell>
                    <TableCell>
                      <div className="flex min-w-36 flex-col gap-1.5">
                        <span className={cn("inline-flex w-fit items-center rounded-md px-2 py-0.5 text-xs font-medium", manualOrderStatusClass(r.status))}>{formatManualOrderStatus(r.status)}</span>
                        <select value={r.status} disabled={savingId === r.id} onChange={(e) => void changeStatus(r, e.target.value as ManualOrderRow["status"])} className="h-8 rounded-md border border-input bg-background px-1.5 text-xs" aria-label={`Set status for ${r.reference}`}>
                          {STATUSES.map((s) => <option key={s} value={s}>{formatManualOrderStatus(s)}</option>)}
                        </select>
                        {savingId === r.id ? <span className="text-[11px] text-muted-foreground">Saving…</span> : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Input value={notes[r.id] ?? r.adminNote ?? ""} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} placeholder="Internal note" className="h-8 min-w-28 text-xs" aria-label="Admin note" />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{new Date(r.createdAt).toLocaleString()}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="flex flex-col items-center justify-between gap-3 text-sm sm:flex-row">
            <span className="text-muted-foreground">Showing {total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}</span>
            {totalPages > 1 ? (
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={page === 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))}><IconChevronLeft className="size-4" /> Prev</Button>
                <span className="text-muted-foreground">Page {page} of {totalPages}</span>
                <Button variant="outline" size="sm" disabled={page >= totalPages || loading} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>Next <IconChevronRight className="size-4" /></Button>
              </div>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
