"use client";
import { getProviderSubTransactions } from "@/actions/admin";
import { DiagnosticsTable, fmtDate, fmtMoney, type DiagnosticColumn } from "@/components/admin/diagnostics-table";
import { Badge } from "@/components/ui/badge";

type Row = Record<string, unknown> & { orderItem?: { productName?: string; providerOrderId?: string | null; order?: { reference?: string } } | null };
const columns: DiagnosticColumn<Row>[] = [
  { key: "unit", header: "Unit", render: (r) => <span className="tabular-nums">#{String(r.unitIndex ?? "—")}</span> },
  { key: "status", header: "Status", render: (r) => <Badge variant="secondary">{String(r.status ?? "—")}</Badge> },
  { key: "product", header: "Product", render: (r) => <span className="max-w-44 truncate block">{r.orderItem?.productName ?? "—"}</span> },
  { key: "order", header: "Order", render: (r) => <span className="font-mono text-xs">{r.orderItem?.order?.reference ?? r.orderItem?.providerOrderId ?? "—"}</span> },
  { key: "player", header: "Player", render: (r) => <span className="max-w-36 truncate block">{String(r.playerName ?? r.playerId ?? "—")}</span> },
  { key: "amount", header: "Amount USD", align: "right", render: (r) => fmtMoney(r.amountUsd) },
  { key: "completed", header: "Completed", render: (r) => fmtDate(r.completedAt) },
  { key: "created", header: "Created", render: (r) => fmtDate(r.createdAt) },
];
export default function Page() {
  return <DiagnosticsTable<Row> title="Provider sub-transactions" description="Per-unit provider charges for orders." load={(p) => getProviderSubTransactions(p) as never} columns={columns} />;
}
