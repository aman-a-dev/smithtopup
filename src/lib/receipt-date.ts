
import { MIN_RECEIPT_DATE_ISO } from "@/lib/constants"


/**
 * Receipt payment-date extraction & business cutoff check.
 *
 * The links.et `receipt` object exposes a payment timestamp under a
 * provider-specific field. We normalise every format we've observed into
 * a JS Date (UTC), then compare against a configurable cutoff.
 *
 * Observed formats:
 *   • Telebirr (`telebirr-html`) → "DD-MM-YYYY HH:MM:SS"  (Addis time, no TZ)
 *   • CBE PDF                    → "M/D/YYYY, HH:MM:SS AM/PM" (Addis time)
 *   • CBE JSON (`mb-json`)       → ISO 8601 with Z or ±HH:MM
 *   • Others                     → ISO 8601, "YYYY-MM-DD HH:MM:SS", or
 *                                  Unix seconds/milliseconds
 *
 * Any value we cannot parse is treated as "unreadable" → the caller should
 * reject with code RECEIPT_DATE_UNREADABLE (safer than silently accepting).
 */

/**
 * Earliest acceptable payment instant (strictly after this).
 *
 * Defaults to "2026-12-07T19:29:48+03:00" (Africa/Addis_Ababa). Override
 * per environment via MIN_RECEIPT_DATE — any ISO 8601 string with timezone
 * is accepted.
 */
export const MIN_RECEIPT_DATE: Date = (() => {
  const raw = MIN_RECEIPT_DATE_ISO ?? "2026-12-07T19:29:48+03:00";
  const d = new Date(raw);
  if (!Number.isFinite(d.getTime())) {
    // Fail loud in logs, fall back to the hardcoded default so we never
    // accidentally disable the guard with a bad env var.
    console.error(
      `[receipt-date] Invalid MIN_RECEIPT_DATE=${JSON.stringify(raw)} — using default.`,
    );
    return new Date("2026-12-07T19:29:48+03:00");
  }
  return d;
})();

/** Africa/Addis_Ababa is a fixed UTC+3 offset (no DST). */
const ADDIS_OFFSET_HOURS = 3;

export type ReceiptDateResult =
  | { ok: true; date: Date; raw: string | number }
  | { ok: false; error: string; raw?: string | number };

/** Candidate keys checked in order — earliest wins because `paymentDate` is canonical. */
const DATE_KEYS = [
  "paymentDate",
  "payment_date",
  "transaction_date",
  "transactionDate",
  "paidAt",
  "paid_at",
  "paidTime",
  "transaction_time",
  "transactionTime",
  "completedAt",
  "completed_at",
  "date",
  "datetime",
] as const;

/**
 * Parse a DD-MM-YYYY / M-D-YYYY / M/D/YYYY date string that was rendered by
 * the bank in Addis Ababa local time (UTC+3) and has NO timezone marker.
 */
function parseAsAddis(
  year: number,
  month: number, // 1-based
  day: number,
  hour: number,
  minute: number,
  second: number,
): Date {
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return new Date(NaN);
  const local = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  if (local.getUTCFullYear() !== year || local.getUTCMonth() !== month - 1 || local.getUTCDate() !== day) return new Date(NaN);
  return new Date(local.getTime() - ADDIS_OFFSET_HOURS * 60 * 60 * 1000);
}

/** Try to parse one value into a UTC Date. Returns null on failure. */
function tryParse(value: unknown): Date | null {
  if (value == null) return null;

  // Unix timestamp (seconds or milliseconds)
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0) return null;
    const ms = value > 1e12 ? value : value * 1000;
    const d = new Date(ms);
    return Number.isFinite(d.getTime()) ? d : null;
  }

  if (typeof value !== "string") return null;
  const s = value.trim();
  if (!s) return null;

  // 1) ISO 8601 with explicit timezone or Z — safe to hand to Date.
  if (
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/.test(
      s,
    )
  ) {
    const parts = s.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/);
    if (!parts) return null;
    const calendarCheck = parseAsAddis(+parts[1], +parts[2], +parts[3], +parts[4], +parts[5], +parts[6]);
    if (!Number.isFinite(calendarCheck.getTime())) return null;
    const d = new Date(s);
    return Number.isFinite(d.getTime()) ? d : null;
  }

  // Ebirr timestamps include an explicit UTC+3 offset and optional EAT label.
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})\s+\+0300(?:\s+EAT)?$/i);
  if (m) {
    const local = parseAsAddis(+m[1], +m[2], +m[3], +m[4], +m[5], +m[6]);
    return Number.isFinite(local.getTime()) ? local : null;
  }

  // 2) "YYYY-MM-DD HH:MM:SS" or "YYYY-MM-DDTHH:MM:SS" (no TZ → Addis)
  m = s.match(
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/,
  );
  if (m) return parseAsAddis(+m[1], +m[2], +m[3], +m[4], +m[5], +m[6]);

  // 3) Telebirr: "DD-MM-YYYY HH:MM:SS"
  m = s.match(/^(\d{2})-(\d{2})-(\d{4})[ T](\d{2}):(\d{2}):(\d{2})$/);
  if (m) return parseAsAddis(+m[3], +m[2], +m[1], +m[4], +m[5], +m[6]);

  // 4) "D/M/YYYY, HH:MM:SS AM/PM" or "M/D/YYYY HH:MM:SS" (CBE PDF & friends)
  m = s.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})[,\s]+(\d{1,2}):(\d{2}):(\d{2})(?:\s*(AM|PM|am|pm))?$/,
  );
  if (m) {
    let hour = +m[4];
    const ampm = m[7]?.toUpperCase();
    if (ampm === "PM" && hour < 12) hour += 12;
    if (ampm === "AM" && hour === 12) hour = 0;

    // Disambiguate M/D vs D/M: whichever part is >12 wins.
    const a = +m[1];
    const b = +m[2];
    let day: number;
    let month: number;
    if (a > 12) {
      day = a;
      month = b; // must be D/M
    } else if (b > 12) {
      day = b;
      month = a; // must be M/D
    } else {
      month = a;
      day = b; // default M/D (CBE PDF uses M/D)
    }
    return parseAsAddis(+m[3], month, day, hour, +m[5], +m[6]);
  }

  // 5) Last resort — let JS try (handles a wide tail of exotic formats).
  const d = new Date(s);
  return Number.isFinite(d.getTime()) ? d : null;
}

/**
 * Extract the payment timestamp from a links.et `receipt` object.
 * Returns `{ ok: false }` when nothing parseable is found — the caller
 * should reject with RECEIPT_DATE_UNREADABLE.
 */
export function extractReceiptDate(receipt: unknown): ReceiptDateResult {
  if (!receipt || typeof receipt !== "object" || Array.isArray(receipt)) {
    return { ok: false, error: "Receipt payload is not an object." };
  }

  const r = receipt as Record<string, unknown>;

  for (const key of DATE_KEYS) {
    if (!(key in r)) continue;
    const raw = r[key];
    const parsed = tryParse(raw);
    if (parsed) return { ok: true, date: parsed, raw: raw as string | number };
  }

  return {
    ok: false,
    error:
      "Receipt does not expose a payment date in a recognised format. " +
      "Please contact support.",
  };
}

/**
 * Business rule: the receipt's payment date must be **strictly after**
 * MIN_RECEIPT_DATE. Returns null on success, or a user-facing error string.
 */
export function checkReceiptNotBefore(
  paymentDate: Date,
  cutoff: Date = MIN_RECEIPT_DATE,
): string | null {
  // "not before X" + "after X" → strictly after X.
  if (paymentDate.getTime() <= cutoff.getTime()) {
    return (
      `This receipt was paid on ${paymentDate.toISOString()}, which is not ` +
      `after the earliest acceptable time (${cutoff.toISOString()}). ` +
      `Please complete a new payment and submit a fresh receipt.`
    );
  }
  return null;
}
/** Reject receipts submitted more than 30 minutes after payment, or with future timestamps. */
export function checkReceiptFreshness(paymentDate: Date, now: Date = new Date(), maxAgeMinutes = 30): string | null {
  const ageMs = now.getTime() - paymentDate.getTime();
  if (ageMs < 0) return "The receipt payment time is in the future. Please contact support.";
  if (ageMs > maxAgeMinutes * 60_000) return `Receipts submitted more than ${maxAgeMinutes} minutes after payment are not accepted.`;
  return null;
}
