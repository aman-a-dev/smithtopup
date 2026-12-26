"use client";
import { getVoucherCodes } from "@/actions/admin";
import { DiagnosticsTable, fmtDate, type DiagnosticColumn } from "@/components/admin/diagnostics-table";
import { CopyValue } from "@/components/admin/copy-value";

type Row = Record<string, unknown> & { orderItem?: { productName?: string; order?: { reference?: string } } | null };
const columns: DiagnosticColumn<Row>[] = [
  { key: "code", header: "Code", render: (r) => <span className="inline-flex items-center gap-1 font-mono text-xs">{String(r.code ?? "—")}<CopyValue value={String(r.code ?? "")} label="Copy code" /></span> },
  { key: "serial", header: "Serial", render: (r) => <span className="font-mono text-xs">{String(r.serialNumber ?? "—")}</span> },
  { key: "product", header: "Product", render: (r) => <span className="max-w-44 truncate block">{r.orderItem?.productName ?? "—"}</span> },
  { key: "order", header: "Order", render: (r) => <span className="font-mono text-xs">{r.orderItem?.order?.reference ?? "—"}</span> },
  { key: "expiry", header: "Expiry", render: (r) => fmtDate(r.expiryDate) },
  { key: "delivered", header: "Delivered", render: (r) => fmtDate(r.deliveredAt) },
  { key: "created", header: "Created", render: (r) => fmtDate(r.createdAt) },
];
export default function Page() {
  return <DiagnosticsTable<Row> title="Voucher codes" description="Delivered voucher codes for voucher products." load={(p) => getVoucherCodes(p) as never} columns={columns} />;
}
