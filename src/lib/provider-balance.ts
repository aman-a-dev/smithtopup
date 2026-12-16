import { getAccount, type AccountInfo } from "@/lib/shop2topup";

/**
 * Provider wallet guard.
 *
 * shop2topup charges the reseller wallet the moment POST /orders/create is
 * accepted. If the wallet can't cover `providerPriceUsd × quantity`, the call
 * fails with INSUFFICIENT_BALANCE *after* we may have already captured the
 * customer's ETB payment. This module lets the checkout and fulfilment paths
 * route verified, low-wallet orders to manual review instead of rejecting the
 * customer's order. The provider remains the final guard if the cached wallet
 * changes between verification and order placement.
 *
 * Money is compared as scaled integers (micro-USD), never as floats — the API
 * contract is a six-decimal string and the SDK explicitly warns against floats.
 */

const MICRO = BigInt(1_000_000);
const ZERO = BigInt(0);




/**
 * Extra headroom required on top of the order cost. 0 = exact comparison
 * ("wallet 5.00 → a 3.00 item passes, a 10.00 item does not").
 */
const HEADROOM_USD = "0";

/** /account is rate-limited to 60 req / 60 s per account. */
const ACCOUNT_CACHE_TTL_MS = 10_000;

export type BalanceFailureCode =
  | "SHOP_BALANCE_LOW"
  | "SHOP_BALANCE_UNKNOWN"
  | "SHOP_UNAVAILABLE";

export type BalanceCheck =
  | { ok: true; balanceUsd: string; requiredUsd: string; requiresManualReview?: boolean; shortfallUsd?: string }
  | {
    ok: false;
    code: BalanceFailureCode;
    /** User-facing. Safe to surface in a toast. */
    error: string;
    balanceUsd?: string;
    requiredUsd?: string;
    /** For logs only — never show to the customer. */
    shortfallUsd?: string;
  };

/** User-facing copy for "our supplier wallet can't fund this right now". */
export const PROVIDER_LOW_BALANCE_MESSAGE =
  "This item is briefly unavailable — we're restocking our supplier balance. " +
  "Please try again later; you have not been charged.";

// ─────────────────────────────────────────────
// Decimal string → micro-units (BigInt, 6 dp)
// ─────────────────────────────────────────────

/**
 * Parse a decimal string (e.g. "1250.500000", "0.95", Prisma Decimal's
 * toString) into millionths. Falls back to Number() only for exotic inputs
 * (scientific notation) that the provider never actually sends.
 */
export function toMicroUsd(value: string | number): bigint {
  const raw = typeof value === "number" ? value.toString() : value.trim();
  if (!raw) return ZERO;

  if (!/^-?\d+(\.\d+)?$/.test(raw)) {
    const n = Number(raw);
    if (!Number.isFinite(n)) return ZERO;
    return BigInt(Math.round(n * Number(MICRO)));
  }

  const negative = raw.startsWith("-");
  const body = negative ? raw.slice(1) : raw;
  const [intPart, fracPart = ""] = body.split(".");
  const frac = (fracPart + "000000").slice(0, 6);

  const micro = BigInt(intPart || "0") * MICRO + BigInt(frac || "0");
  return negative ? -micro : micro;
}

/** Micro-units → canonical six-decimal string for messages/logs. */
export function fromMicroUsd(micro: bigint): string {
  const negative = micro < ZERO;
  const abs = negative ? -micro : micro;
  const whole = abs / MICRO;
  const frac = (abs % MICRO).toString().padStart(6, "0");
  return `${negative ? "-" : ""}${whole}.${frac}`;
}

// ─────────────────────────────────────────────
// Cached /account read
// ─────────────────────────────────────────────

type CachedAccount = { at: number; account: AccountInfo };
let cache: CachedAccount | null = null;

/**
 * `getAccount()` is typed as returning only the envelope (`ApiEnvelope<T>`),
 * even though the payload is spread into the same object — every existing
 * caller casts the same way (see `actions/admin.ts`).
 */
async function loadAccount(force = false): Promise<AccountInfo> {
  if (!force && cache && Date.now() - cache.at < ACCOUNT_CACHE_TTL_MS) {
    return cache.account;
  }

  const res = await getAccount();
  const account = (res as unknown as { account: AccountInfo }).account;
  cache = { at: Date.now(), account };
  return account;
}

/** Drop the cached balance — call after a successful order or a sync. */
export function invalidateProviderBalanceCache(): void {
  cache = null;
}

// ─────────────────────────────────────────────
// The guard
// ─────────────────────────────────────────────

/**
 * Verify the provider wallet can cover `requiredUsd` before we accept money
 * from the customer.
 *
 * `requiredUsd` is the *provider* cost (`providerPriceUsd × quantity`), not
 * the ETB retail price. Pass `null` when the cost is unknown (e.g. prices are
 * locked with RELOAD_REQUIRED) — the guard then only checks that the account
 * is enabled and lets the provider's own error surface later.
 */

export async function ensureProviderCanCover(
  requiredUsd: string | null,
): Promise<BalanceCheck> {
  let account: AccountInfo;

  try {
    account = await loadAccount();
  } catch (err) {
    const code = (err as { code?: string })?.code;

    // A frozen / unloaded account can't sell anything, regardless of amount.
    if (code === "ACCOUNT_FROZEN" || code === "RELOAD_REQUIRED") {
      return {
        ok: false,
        code: "SHOP_UNAVAILABLE",
        error: PROVIDER_LOW_BALANCE_MESSAGE,
      };
    }

    // Unknown state: don't block the customer on a provider blip — the
    // provider's own error path still guards us. Return ok so checkout works.
    return {
      ok: true,
      balanceUsd: "0.000000",
      requiredUsd: requiredUsd ?? "0.000000",
    };
  }

  // FIX: Only treat the account as disabled when `enabled` is explicitly `false`.
  // The sandbox /account response may omit `enabled` entirely (undefined),
  // which should be treated as "enabled" if the request succeeded.
  if (account.enabled === false) {
    return {
      ok: false,
      code: "SHOP_UNAVAILABLE",
      error: PROVIDER_LOW_BALANCE_MESSAGE,
    };
  }

  if (requiredUsd === null) {
    return {
      ok: true,
      balanceUsd: account.wallet,
      requiredUsd: "0.000000",
    };
  }

  const balanceMicro = toMicroUsd(account.wallet);
  const requiredMicro = toMicroUsd(requiredUsd) + toMicroUsd(HEADROOM_USD);

  if (balanceMicro < requiredMicro) {
    return {
      ok: true,
      requiresManualReview: true,
      balanceUsd: fromMicroUsd(balanceMicro),
      requiredUsd: fromMicroUsd(requiredMicro),
      shortfallUsd: fromMicroUsd(requiredMicro - balanceMicro),
    };
  }

  return {
    ok: true,
    balanceUsd: fromMicroUsd(balanceMicro),
    requiredUsd: fromMicroUsd(requiredMicro),
  };
}
