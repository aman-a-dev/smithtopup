"use client";

import { useCallback, useEffect, useState } from "react";
import { IconChevronLeft, IconChevronRight, IconRefresh, IconSearch } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";

export type DiagnosticColumn<T> = { key: string; header: string; render: (row: T) => React.ReactNode; align?: "right" | "left" };
const PAGE_SIZE = 25;

export function DiagnosticsTable<T extends Record<string, unknown>>({
  title, description, load, columns,
}: {
  title: string;
  description: string;
  load: (params: { search?: string; limit: number; offset: number }) => Promise<{ rows: T[]; total: number }>;
  columns: DiagnosticColumn<T>[];
}) {
  const [rows, setRows] = useState<T[] | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [activeSearch, setActiveSearch] = useState("");
  const [page, setPage] = useState(1);

  const doLoad = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const r = await load({ search: activeSearch || undefined, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
      setRows(r.rows); setTotal(r.total);
    } catch (e) { setError(e instanceof Error ? e.message : "Failed to load."); }
    finally { setLoading(false); }
  }, [load, activeSearch, page]);

  useEffect(() => { const t = setTimeout(() => void doLoad(), 0); return () => clearTimeout(t); }, [doLoad]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6 mx-5 my-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl font-extrabold sm:text-2xl">{title}</h1>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void doLoad()} disabled={loading}><IconRefresh className="size-4" /> Refresh</Button>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); setActiveSearch(searchInput.trim()); setPage(1); }} className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <IconSearch className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search…" className="pl-9" />
        </div>
        <Button type="submit" disabled={loading}>Search</Button>
      </form>
      {loading ? (
        <div className="space-y-3" aria-hidden>{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
      ) : error ? (
        <Empty><EmptyHeader><EmptyTitle>Couldn't load</EmptyTitle><EmptyDescription>{error}</EmptyDescription></EmptyHeader></Empty>
      ) : !rows || rows.length === 0 ? (
        <Empty><EmptyHeader><EmptyTitle>Nothing found</EmptyTitle><EmptyDescription>No records match.</EmptyDescription></EmptyHeader></Empty>
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border bg-card">
            <Table>
              <TableHeader><TableRow>{columns.map((c) => <TableHead key={c.key} className={c.align === "right" ? "text-right" : ""}>{c.header}</TableHead>)}</TableRow></TableHeader>
              <TableBody>
                {rows.map((row, i) => (
                  <TableRow key={String(row.id ?? i)}>
                    {columns.map((c) => <TableCell key={c.key} className={c.align === "right" ? "text-right tabular-nums" : ""}>{c.render(row)}</TableCell>)}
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

export function fmtDate(v: unknown): string {
  if (!v) return "—";
  const d = new Date(v as string);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString();
}
export function fmtMoney(v: unknown): string {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n.toFixed(2) : "—";
}
