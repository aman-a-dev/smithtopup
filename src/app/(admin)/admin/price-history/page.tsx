"use client";
import { getProductPriceHistory } from "@/actions/admin";
import { DiagnosticsTable, fmtDate, fmtMoney, type DiagnosticColumn } from "@/components/admin/diagnostics-table";
import { Badge } from "@/components/ui/badge";

type Row = Record<string, unknown> & { product?: { name?: string } | null };
const columns: DiagnosticColumn<Row>[] = [
  { key: "product", header: "Product", render: (r) => <span className="max-w-48 truncate block">{r.product?.name ?? "—"}</span> },
  { key: "unit", header: "Unit USD", align: "right", render: (r) => fmtMoney(r.unitPriceUsd) },
  { key: "original", header: "Original USD", align: "right", render: (r) => fmtMoney(r.originalPriceUsd) },
  { key: "discount", header: "Discount", render: (r) => r.discountApplied ? <Badge>Applied</Badge> : <span className="text-muted-foreground">—</span> },
  { key: "sell", header: "Sell ETB", align: "right", render: (r) => fmtMoney(r.sellPriceEtb) },
  { key: "captured", header: "Captured", render: (r) => fmtDate(r.capturedAt) },
];
export default function Page() {
  return <DiagnosticsTable<Row> title="Product price history" description="Provider price snapshots captured over time." load={(p) => getProductPriceHistory(p) as never} columns={columns} />;
}
