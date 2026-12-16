import { createHash } from "node:crypto";

/** Stable opaque replacement that cannot expose the original receipt reference. */
export function refundedReceiptIdentifier(paymentId: string, receiptReference: string): string {
  const digest = createHash("sha256")
    .update(paymentId)
    .update("\0")
    .update(receiptReference)
    .digest("hex");
  return `redacted-${digest}`;
}
