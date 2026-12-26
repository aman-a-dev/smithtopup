"use client";
import { getWebhookEvents } from "@/actions/admin";
import { DiagnosticsTable, fmtDate, type DiagnosticColumn } from "@/components/admin/diagnostics-table";
import { Badge } from "@/components/ui/badge";

type Row = Record<string, unknown>;
const columns: DiagnosticColumn<Row>[] = [
  { key: "type", header: "Event", render: (r) => <span className="font-mono text-xs">{String(r.eventType ?? "—")}</span> },
  { key: "providerOrder", header: "Provider order", render: (r) => <span className="font-mono text-xs">{String(r.providerOrderId ?? "—")}</span> },
  { key: "sig", header: "Signature", render: (r) => <Badge variant={r.signatureValid ? "default" : "destructive"}>{r.signatureValid ? "Valid" : "Invalid"}</Badge> },
  { key: "processed", header: "Processed", render: (r) => <Badge variant={r.processed ? "default" : "secondary"}>{r.processed ? "Yes" : "No"}</Badge> },
  { key: "received", header: "Received", render: (r) => fmtDate(r.receivedAt) },
  { key: "processedAt", header: "Processed at", render: (r) => fmtDate(r.processedAt) },
];
export default function Page() {
  return <DiagnosticsTable<Row> title="Webhook events" description="Every shop2topup callback, stored raw." load={(p) => getWebhookEvents(p) as never} columns={columns} />;
}
