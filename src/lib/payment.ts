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
  readonly retryAfter?: number;
  readonly detected?: string;
  readonly used?: number;
  readonly cap?: number;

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

function determineRetryable(httpStatus: number, code: string): boolean {
  if (httpStatus === 400) {
    if (code === "invalid_json" || code === "invalid_request") return false;
    if (code === "not_an_image") return false;
    if (!code) return true;
  }
  if (httpStatus === 401) return false;
  if (httpStatus === 429) {
    if (code === "rate_limited") return true;
    if (code === "quota_exceeded") return false;
    if (code === "image_cap_reached") return false;
    if (code === "ocr_daily_cap_reached") return false;
  }
  if (httpStatus === 502) return true;
  if (httpStatus === 503) return false;
  return false;
}

async function parseLinksEtError(res: Response): Promise<LinksEtError> {
  let body: Record<string, unknown> = {};
  try {
    const parsed: unknown = await res.json();
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      body = parsed as Record<string, unknown>;
    }
  } catch {
    /* non-JSON body */
  }
  const rawError = body.error;
  const err = rawError && typeof rawError === "object" && !Array.isArray(rawError)
    ? rawError as Record<string, unknown>
    : {};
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
    detected: typeof err.detected === "string" ? err.detected : undefined,
    used: typeof err.used === "number" ? err.used : undefined,
    cap: typeof err.cap === "number" ? err.cap : undefined,
  });
}

/* ---------- Response shapes ---------- */

export interface Receipt {
  source: string;
  [key: string]: unknown;
}

export interface ReceiverCheck {
  /** true = paid to you, false = paid to someone else, null = cannot tell */
  match: boolean | null;
  account: "match" | "mismatch" | "not_shown" | "not_sent";
  name: "match" | "mismatch" | "not_shown" | "not_sent";
  receiver: { name: string | null; account: string | null } | null;
}

export interface AmountCheck {
  match: boolean | null;
  result: "exact" | "over" | "under" | null;
  expected: number;
  paid: number | null;
  difference: number | null;
}

export interface ReceiptHistory {
  scope: "account";
  checkedBefore: boolean;
  previousChecks: number;
  firstCheckedAt: string | null;
  lastCheckedAt: string | null;
}

export interface VerifyExpect {
  /** Your account/wallet/phone, in full. 0911000000 / 251911000000 both work. */
  receiverAccount?: string;
  /** Full name the account is held in. */
  receiverName?: string;
  /** Birr you should receive (product price × quantity). Number, not string. */
  amount?: number;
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
  cached?: boolean;
  receiverCheck?: ReceiverCheck;
  amountCheck?: AmountCheck;
  history?: ReceiptHistory;
}

export interface VerifyAsync202 {
  processingStatus: "queued";
  requestId: string;
  statusUrl: string;
  eventsUrl: string;
}

export type VerifyReceiptResult = VerifySuccess | VerifyAsync202;

export type VerificationStatusResponse =
  | (VerifySuccess & { processingStatus?: string; requestId?: string })
  | { ok: false; error: string; processingStatus?: string; requestId?: string };

export interface VerifyImageSuccess {
  ok: true;
  providerKey: string;
  resolvedUrl: string;
  httpStatus: number;
  fetchedAt: string;
  receipt?: Receipt;
  receiverCheck?: ReceiverCheck;
  amountCheck?: AmountCheck;
  upstream?: {
    result?: {
      receipt?: Receipt;
    };
    error?: unknown;
  };
}

export type VerifyImageResult = VerifyImageSuccess | VerifyAsync202;

/* ---------- Retry wrapper ---------- */

export interface RetryOptions {
  maxAttempts?: number;
  onRetry?: (err: LinksEtError, attempt: number) => void;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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

      const isBusyBank400 = err.httpStatus === 400 && !err.code;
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
  url?: string;
  reference?: string;
  waitMs?: number;
  idempotencyKey?: string;
  /** Optional receiver/amount checks. Sent through to links.et. */
  expect?: VerifyExpect;
  retry?: RetryOptions;
}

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
  if (params.expect) body.expect = params.expect;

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

export async function getVerificationStatus(
  requestIdOrStatusUrl: string,
): Promise<VerificationStatusResponse> {
  let path: string;
  if (/^https?:\/\//i.test(requestIdOrStatusUrl)) {
    const supplied = new URL(requestIdOrStatusUrl);
    if (supplied.origin !== BASE_URL || !supplied.pathname.startsWith("/api/verify/")) {
      throw new Error("Untrusted links.et status URL");
    }
    path = supplied.toString();
  } else {
    if (!/^[A-Za-z0-9_-]+$/.test(requestIdOrStatusUrl)) throw new Error("Invalid verification request ID");
    path = `${BASE_URL}/api/verify/${requestIdOrStatusUrl}`;
  }

  const res = await fetch(path, { headers: getHeaders() });
  if (!res.ok) throw await parseLinksEtError(res);
  return res.json();
}

export function getVerificationEventsUrl(requestIdOrEventsUrl: string): string {
  if (requestIdOrEventsUrl.startsWith("http")) return requestIdOrEventsUrl;
  return `${BASE_URL}/api/verify/${requestIdOrEventsUrl}/events`;
}

/* ---------- POST /api/verify-image ---------- */

export interface VerifyImageParams {
  images?: Array<{ imageBase64: string }>;
  imageBase64?: string;
  waitMs?: number;
  idempotencyKey?: string;
  expect?: VerifyExpect;
  retry?: RetryOptions;
}

export async function verifyImage(
  params: VerifyImageParams,
): Promise<VerifyImageResult> {
  const body: Record<string, unknown> = {};
  if (params.images) body.images = params.images;
  if (params.imageBase64) body.imageBase64 = params.imageBase64;
  if (params.waitMs !== undefined) body.waitMs = Math.min(params.waitMs, 30_000);
  if (params.expect) body.expect = params.expect;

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

/* ---------- Health / status ---------- */

export async function healthCheck(): Promise<{ ok: boolean; ts: string }> {
  const res = await fetch(`${BASE_URL}/api/verify`);
  return res.json();
}

export async function getStatus(): Promise<unknown> {
  const res = await fetch(`${BASE_URL}/api/status`);
  if (!res.ok) throw new Error(`links.et status ${res.status}`);
  return res.json();
}
