import { randomUUID } from "node:crypto";
import { PAYMENTNAME, PAYMENTNUMBER } from "@/lib/constants";
import { checkReceiptFreshness, checkReceiptNotBefore, extractReceiptDate } from "@/lib/receipt-date";
import { LinksEtError, getVerificationStatus, verifyReceipt, type VerifySuccess, type VerificationStatusResponse } from "@/lib/payment";
import { matchesAllowedReceiverName, type ReceiptProvider } from "@/lib/receipt-url";

type PaymentProvider = "TELEBIRR" | "EBIRR" | "KAAFIBIRR";
export type ReceiptValidation =
  | { ok: true; paymentProvider: PaymentProvider; providerRaw: Record<string, unknown> }
  | { ok: false; error: string; code?: string };

function providerEnum(provider: ReceiptProvider): PaymentProvider {
  return provider === "telebirr" ? "TELEBIRR" : provider === "kaafi" ? "KAAFIBIRR" : "EBIRR";
}

export function parseMoneyCents(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : null;
  if (typeof value !== "string") return null;
  const match = value.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const amount = Number(match[0]);
  return Number.isFinite(amount) && amount >= 0 ? Math.round(amount * 100) : null;
}

export function receiverPaidCents(receipt: Record<string, unknown>, provider: ReceiptProvider, reported: number | null): number | null {
  const fields = provider === "telebirr" ? ["settledAmount"] : ["amount"];
  for (const field of fields) {
    const parsed = parseMoneyCents(receipt[field]);
    if (parsed !== null) return parsed;
  }
  return reported;
}

async function poll(requestId: string, budgetMs = 25_000): Promise<VerificationStatusResponse | null> {
  const deadline = Date.now() + budgetMs;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 3_000));
    try {
      const result = await getVerificationStatus(requestId);
      if (result.ok === false) return result;
      if (result.ok === true && result.receipt) return result;
    } catch (error) {
      if (error instanceof LinksEtError && !error.retryable) throw error;
    }
  }
  return null;
}

function linksError(error: LinksEtError): string {
  if (["invalid_key", "revoked_key", "missing_key"].includes(error.code)) return "Payment verification is unavailable. Please contact support.";
  if (["quota_exceeded", "image_cap_reached", "ocr_daily_cap_reached"].includes(error.code)) return "Daily verification limit reached. Please try again tomorrow.";
  if (error.code === "rate_limited") return "Too many requests. Please wait a moment and retry.";
  if (error.httpStatus === 400) return "Couldn't fetch the receipt. Check the URL and try again.";
  if (error.httpStatus === 502) return "The receipt was found but couldn't be validated. Double-check it and try again.";
  return "Couldn't verify receipt. Please try again.";
}

export async function validateReceipt(input: { url: string; provider: ReceiptProvider; expectedEtb: number }): Promise<ReceiptValidation> {
  let verified: VerifySuccess;
  try {
    const result = await verifyReceipt({
      url: input.url,
      waitMs: 20_000,
      idempotencyKey: `receipt-${randomUUID()}`,
      expect: { receiverAccount: PAYMENTNUMBER, receiverName: PAYMENTNAME[0], amount: input.expectedEtb },
    });
    if ("processingStatus" in result) {
      const polled = await poll(result.requestId);
      if (!polled) return { ok: false, code: "PENDING", error: "Your receipt is still being verified. Please wait a moment and try again with the same receipt." };
      if (polled.ok === false) return { ok: false, error: "Receipt verification failed. Please check the receipt and try again." };
      verified = polled;
    } else verified = result;
  } catch (error) {
    if (error instanceof LinksEtError) return { ok: false, code: error.code, error: linksError(error) };
    return { ok: false, error: "Couldn't verify receipt. Try again." };
  }

  if (verified.history?.checkedBefore) return { ok: false, code: "DUPLICATE_RECEIPT", error: "This receipt has already been used." };
  const receiver = verified.receiverCheck;
  const acceptedName = receiver?.name === "match" || matchesAllowedReceiverName(receiver?.receiver?.name, PAYMENTNAME);
  if (!receiver || receiver.account !== "match" || !acceptedName) {
    return { ok: false, error: `This receipt was not paid to the correct account. Please pay to ${PAYMENTNUMBER} (${PAYMENTNAME.join(" or ")}) and try again.` };
  }

  const receipt = verified.receipt as Record<string, unknown>;
  const status = receipt.transactionStatus;
  if (typeof status === "string" && !["completed", "success", "successful", "paid"].includes(status.trim().toLowerCase())) {
    return { ok: false, code: "RECEIPT_NOT_COMPLETED", error: "This payment has not completed successfully." };
  }
  const paidCents = receiverPaidCents(receipt, input.provider, parseMoneyCents(verified.amountCheck?.paid));
  const expectedCents = Math.round(input.expectedEtb * 100);
  if (paidCents === null) return { ok: false, error: "We couldn't confirm the amount on this receipt. Please try again or contact support." };
  if (paidCents < expectedCents) return { ok: false, error: `Receipt is for ${(paidCents / 100).toFixed(2)} ETB, but ${(expectedCents / 100).toFixed(2)} ETB is required.` };

  const date = extractReceiptDate(receipt);
  if (!date.ok) return { ok: false, code: "RECEIPT_DATE_UNREADABLE", error: "We couldn't confirm when this payment was made. Please contact support with your receipt." };
  const tooOld = checkReceiptNotBefore(date.date) ?? checkReceiptFreshness(date.date);
  if (tooOld) return { ok: false, code: "RECEIPT_TOO_OLD", error: tooOld };
  // Return only the successful provider result (not credentials or request
  // headers) so callers can retain an auditable verification record.
  return {
    ok: true,
    paymentProvider: providerEnum(input.provider),
    providerRaw: JSON.parse(JSON.stringify(verified)) as Record<string, unknown>,
  };
}
