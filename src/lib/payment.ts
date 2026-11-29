const BASE_URL = "https://links.et";

function getHeaders(idempotencyKey?: string): Record<string, string> {
  const key = process.env.LINKS_ET_API_KEY;
  if (!key) throw new Error("LINKS_ET_API_KEY environment variable is not set");

  const headers: Record<string, string> = {
    "x-api-key": key,
    "content-type": "application/json",
  };
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  return headers;
}

/* ---------- Error model ---------- */

export class LinksEtError extends Error {
  readonly code: string;
  readonly httpStatus: number;
  readonly retryable: boolean;
  readonly retryAfter?: number; // seconds
  readonly detected?: string;   // for not_an_image
  readonly used?: number;       // for quota_exceeded
  readonly cap?: number;        // for quota_exceeded

  constructor(opts: {
    code: string;
    message: string;
    httpStatus: number;
    retryable: boolean;
    retryAfter?: number;
    detected?: string;
    used?: number;
    cap?: number;
  }) {
    super(opts.message);
    this.name = "LinksEtError";
    this.code = opts.code;
    this.httpStatus = opts.httpStatus;
    this.retryable = opts.retryable;
    this.retryAfter = opts.retryAfter;
    this.detected = opts.detected;
    this.used = opts.used;
    this.cap = opts.cap;
  }
}

/** Maps agents.md error table → retryable flag. */
function determineRetryable(httpStatus: number, code: string): boolean {
  if (httpStatus === 400) {
    if (code === "invalid_json" || code === "invalid_request") return false;
    if (code === "not_an_image") return false;
    // "400 none — Yes, with backoff. bad URL or gave up waiting for a busy bank."
    if (!code) return true;
  }
  if (httpStatus === 401) return false; // missing_key, invalid_key, revoked_key
  if (httpStatus === 429) {
    if (code === "rate_limited") return true;
    if (code === "quota_exceeded") return false; // Retry-After can be days
    if (code === "image_cap_reached") return false; // monthly allowance
    if (code === "ocr_daily_cap_reached") return false; // "later", not immediate
  }
  if (httpStatus === 502) return true; // bank answered, receipt failed validation
  if (httpStatus === 503) return false; // ai_not_configured
  return false;
}

async function parseLinksEtError(res: Response): Promise<LinksEtError> {
  let body: any = {};
  try {
    body = await res.json();
  } catch {
    /* non-JSON body */
  }
  const err = body?.error ?? {};
  const code = String(err.code || "");
  const message = String(err.message || `HTTP ${res.status}`);
  const retryAfterHeader = res.headers.get("Retry-After");
  const retryAfter = retryAfterHeader ? Number(retryAfterHeader) : undefined;

  return new LinksEtError({
    code,
    message,
    httpStatus: res.status,
    retryable: determineRetryable(res.status, code),
    retryAfter,
    detected: err.detected,
    used: err.used,
    cap: err.cap,
  });
}

/* ---------- Response shapes ---------- */

export interface Receipt {
  /** Switch on this, never on the host or providerKey. */
  source: string;
  [key: string]: unknown;
}

export interface VerifySuccess {
  ok: true;
  providerKey: string;
  resolvedUrl: string;
  httpStatus: number;
  fetchedAt: string;
  rawHtmlLength?: number;
  error: null;
  receipt: Receipt;
}

export interface VerifyAsync202 {
  processingStatus: "queued";
  requestId: string;
  statusUrl: string;  // e.g. /api/verify/{id}
  eventsUrl: string;  // SSE stream
}

export type VerifyReceiptResult = VerifySuccess | VerifyAsync202;

export interface VerifyImageSuccess {
  ok: true;
  providerKey: string;
  resolvedUrl: string;
  httpStatus: number;
  fetchedAt: string;
  receipt?: Receipt;          // detector output — not a receipt
  upstream?: {
    result?: {
      receipt?: Receipt;      // trusted receipt is here
    };
    error?: unknown;
  };
}

export type VerifyImageResult = VerifyImageSuccess | VerifyAsync202;

/* ---------- Retry wrapper (respects agents.md rules) ---------- */

export interface RetryOptions {
  maxAttempts?: number; // default 3
  onRetry?: (err: LinksEtError, attempt: number) => void;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Retries only when the error table says so.
 * - 429 rate_limited → waits Retry-After
 * - 502 → 1–2s jitter
 * - 400 with no code → exponential backoff
 * - quota_exceeded / image_cap_reached / ocr_daily_cap_reached → NOT retried here
 * - 401 / invalid_json / not_an_image → NOT retried
 * Treats 3 consecutive 502s or busy-bank 400s as an outage and stops.
 */
async function withRetry<T>(
  operation: () => Promise<T>,
  opts: RetryOptions = {},
): Promise<T> {
  const maxAttempts = opts.maxAttempts ?? 3;
  let consecutiveHard = 0;
  let lastError: LinksEtError | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (err) {
      if (!(err instanceof LinksEtError)) throw err;
      lastError = err;
      if (!err.retryable) throw err;

      const isBusyBank400 =
        err.httpStatus === 400 && !err.code;
      const is502 = err.httpStatus === 502;
      if (is502 || isBusyBank400) {
        consecutiveHard++;
        if (consecutiveHard >= 3) throw err;
      } else {
        consecutiveHard = 0;
      }

      if (attempt === maxAttempts) throw err;

      let delayMs: number;
      if (err.httpStatus === 429 && err.retryAfter) {
        delayMs = err.retryAfter * 1000;
      } else if (is502) {
        delayMs = 1000 + Math.random() * 1000;
      } else {
        delayMs = Math.min(1000 * 2 ** (attempt - 1), 10_000) + Math.random() * 500;
      }

      opts.onRetry?.(err, attempt);
      await sleep(delayMs);
    }
  }
  throw lastError!;
}

/* ---------- POST /api/verify ---------- */

export interface VerifyReceiptParams {
  /** Full receipt URL. Works for every provider. */
  url?: string;
  /** telebirr only. Same as transactioninfo.ethiotelecom.et/receipt/… */
  reference?: string;
  /** Block up to this many ms, then return 202. Clamped to 30 000. */
  waitMs?: number;
  /** Optional. Same key replays the first call’s requestId even on failure. */
  idempotencyKey?: string;
  retry?: RetryOptions;
}

/**
 * Verifies one receipt. Exactly one of `url` or `reference` is required.
 *
 * Siinqee links are NOT retried automatically (their receipts allow ~5 views total).
 * quota_exceeded and image_cap_reached are thrown immediately — handle them separately.
 */
export async function verifyReceipt(
  params: VerifyReceiptParams,
): Promise<VerifyReceiptResult> {
  if ((params.url && params.reference) || (!params.url && !params.reference)) {
    throw new Error("verifyReceipt: pass exactly one of `url` or `reference`");
  }

  const body: Record<string, unknown> = {};
  if (params.url) body.url = params.url;
  if (params.reference) body.reference = params.reference;
  if (params.waitMs !== undefined) body.waitMs = Math.min(params.waitMs, 30_000);

  // Siinqee: disable automatic retry entirely.
  const isSiinqee = params.url?.toLowerCase().includes("siinqee") ?? false;
  const retryOpts = isSiinqee
    ? { ...params.retry, maxAttempts: 1 }
    : params.retry ?? {};

  return withRetry(async () => {
    const res = await fetch(`${BASE_URL}/api/verify`, {
      method: "POST",
      headers: getHeaders(params.idempotencyKey),
      body: JSON.stringify(body),
    });

    if (!res.ok) throw await parseLinksEtError(res);
    return (await res.json()) as VerifyReceiptResult;
  }, retryOpts);
}

/* ---------- Async follow-up (202) ---------- */

/**
 * Poll this after a 202. Returns the same success envelope once resolved,
 * plus `processingStatus` and `requestId`.
 */
export async function getVerificationStatus(
  requestIdOrStatusUrl: string,
): Promise<VerifySuccess & { processingStatus: string; requestId: string }> {
  const path = requestIdOrStatusUrl.startsWith("http")
    ? requestIdOrStatusUrl
    : `${BASE_URL}/api/verify/${requestIdOrStatusUrl}`;

  const res = await fetch(path, { headers: getHeaders() });
  if (!res.ok) throw await parseLinksEtError(res);
  return res.json();
}

/** SSE stream URL for a 202 requestId. */
export function getVerificationEventsUrl(requestIdOrEventsUrl: string): string {
  if (requestIdOrEventsUrl.startsWith("http")) return requestIdOrEventsUrl;
  return `${BASE_URL}/api/verify/${requestIdOrEventsUrl}/events`;
}

/* ---------- POST /api/verify-image ---------- */

export interface VerifyImageParams {
  /** Up to 5 images of the same transaction. 5 MB base64 each. */
  images?: Array<{ imageBase64: string }>;
  /** Single-image shorthand. */
  imageBase64?: string;
  waitMs?: number;
  idempotencyKey?: string;
  retry?: RetryOptions;
}

/**
 * Screenshot → AI detector → chains into /api/verify.
 * The trusted receipt is at `upstream.result.receipt`; `receipt` is only detector output.
 */
export async function verifyImage(
  params: VerifyImageParams,
): Promise<VerifyImageResult> {
  const body: Record<string, unknown> = {};
  if (params.images) body.images = params.images;
  if (params.imageBase64) body.imageBase64 = params.imageBase64;
  if (params.waitMs !== undefined) body.waitMs = Math.min(params.waitMs, 30_000);

  if (!params.images && !params.imageBase64) {
    throw new Error("verifyImage: pass either `images` or `imageBase64`");
  }
  if (params.images && params.images.length > 5) {
    throw new Error("verifyImage: up to 5 images per request");
  }

  return withRetry(async () => {
    const res = await fetch(`${BASE_URL}/api/verify-image`, {
      method: "POST",
      headers: getHeaders(params.idempotencyKey),
      body: JSON.stringify(body),
    });

    if (!res.ok) throw await parseLinksEtError(res);
    return (await res.json()) as VerifyImageResult;
  }, params.retry ?? {});
}

/* ---------- Health / status (no key required) ---------- */

export async function healthCheck(): Promise<{ ok: boolean; ts: string }> {
  const res = await fetch(`${BASE_URL}/api/verify`);
  return res.json();
}

export async function getStatus(): Promise<unknown> {
  const res = await fetch(`${BASE_URL}/api/status`);
  if (!res.ok) throw new Error(`links.et status ${res.status}`);
  return res.json();
}