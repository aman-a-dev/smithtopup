import "server-only";

import prisma from "@/lib/prisma";
import { ACTUAL_USD_RATE_ETB, SHOP2TOPUP_USD_RATE_ETB } from "@/lib/constants";

/**
 * Profit monitor — plain-English version.
 *
 * How the money works
 * ───────────────────
 * 1 USD costs you ACTUAL_USD_RATE_ETB birr to buy (default 196, overridable
 *    via the ACTUAL_USD_RATE_ETB env var). You load USD into your
 *    shop2topup wallet, and every completed order spends some of that USD
 *    (the provider's charged price).
 * 2 You sell to customers in ETB (sellPriceEtb). So:
 *
 *      totalUsdDeposited   = USD still in wallet + USD already spent
 *      totalInvestmentEtb  = totalUsdDeposited × ACTUAL rate   (what you paid in)
 *      totalSalesEtb       = sum of COMPLETED order totals
 *      totalCostEtb        = USD spent × ACTUAL rate           (true cost)
 *      profitEtb           = totalSalesEtb − totalCostEtb      (real profit)
 *      profitAtShopRateEtb = totalSalesEtb − USD spent × SHOP rate (200)
 *                            (what profit looks like valued at the rate
 *                            shop2topup effectively charges you, 200)
 *
 * Example: you buy 1 USD for 196 ETB, it sells a product for 200 ETB.
 *   profit = 200 − 196 = 4 ETB. At the shop rate (200) profit = 0.
 *
 * All maths is done in integer micro-USD / cents to avoid float drift,
 * then converted to plain numbers for display.
 */

const SCALE = 1_000_000;

function toMicro(value: unknown): bigint {
  const raw = String(value ?? "0").trim();
  if (!raw) return BigInt(0);
  const negative = raw.startsWith("-");
  const [whole, fraction = ""] = (negative ? raw.slice(1) : raw).split(".");
  const micro = BigInt(whole || "0") * BigInt(SCALE) + BigInt((fraction + "000000").slice(0, 6));
  return negative ? -micro : micro;
}

function microToNumber(micro: bigint): number {
  return Number(micro) / SCALE;
}

function rateFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export interface ProfitMonitoring {
  /** ETB you actually pay per 1 USD (default 196). */
  actualUsdRateEtb: number;
  /** Rate shop2topup effectively charges you (default 200). */
  shop2topupUsdRateEtb: number;
  /** Wallet now + USD spent on completed orders. */
  totalUsdDeposited: number;
  /** totalUsdDeposited × actual rate — everything you have put in. */
  totalActualInvestmentEtb: number;
  /** Live shop2topup wallet balance (USD). */
  currentShop2topupBalanceUsd: number;
  /** Same wallet, expressed in ETB at the actual rate. */
  currentWalletValueEtb: number;
  /** Sum of COMPLETED order totals (ETB received from customers). */
  totalSuccessfulSalesEtb: number;
  /** USD spent on completed orders. */
  totalUsdSpent: number;
  /** totalUsdSpent × actual rate — your true product cost in ETB. */
  totalActualProductCostsEtb: number;
  /** totalUsdSpent × shop rate — product cost valued at 200 ETB/USD. */
  totalShopRateProductCostsEtb: number;
  /** Sales − true cost. The real profit. */
  actualGrossProfitEtb: number;
  /** Sales − cost at shop rate. */
  shop2topupValuationProfitEtb: number;
  /** Completed order count used in the calculation. */
  completedOrderCount: number;
  depositTotalIsDerived: true;
}

export async function getProfitMonitoring(): Promise<ProfitMonitoring> {
  const actualRate = rateFromEnv("ACTUAL_USD_RATE_ETB", ACTUAL_USD_RATE_ETB);
  const shopRate = rateFromEnv("SHOP2TOPUP_USD_RATE_ETB", SHOP2TOPUP_USD_RATE_ETB);
  const actualMicro = toMicro(actualRate);
  const shopMicro = toMicro(shopRate);

  const [accountRes, orders] = await Promise.all([
    import("@/lib/shop2topup").then(({ getAccount }) => getAccount()),
    prisma.order.findMany({
      where: { status: "COMPLETED" },
      select: {
        totalAmountEtb: true,
        items: {
          select: {
            quantity: true,
            providerChargedUsd: true,
            providerUnitPriceUsd: true,
            expectedUnitPriceUsd: true,
            product: { select: { providerPriceUsd: true } },
          },
        },
      },
    }),
  ]);

  const walletUsd = (accountRes as unknown as { account?: { wallet?: string } }).account?.wallet ?? "0";

  let salesMicroEtb = BigInt(0); // ETB × 1e6
  let spentMicroUsd = BigInt(0); // USD × 1e6
  for (const order of orders) {
    salesMicroEtb += toMicro(order.totalAmountEtb);
    for (const item of order.items) {
      const charged =
        item.providerChargedUsd ??
        item.providerUnitPriceUsd ??
        item.expectedUnitPriceUsd ??
        item.product.providerPriceUsd;
      if (charged == null) continue;
      // providerChargedUsd is already the whole line total; the fallbacks
      // are per-unit prices, so they need × quantity.
      const isLineTotal = item.providerChargedUsd != null;
      spentMicroUsd += toMicro(charged) * (isLineTotal ? BigInt(1) : BigInt(item.quantity));
    }
  }

  const walletMicro = toMicro(walletUsd);
  const depositedMicro = walletMicro + spentMicroUsd;
  const actualCostMicroEtb = (spentMicroUsd * actualMicro) / BigInt(SCALE);
  const shopCostMicroEtb = (spentMicroUsd * shopMicro) / BigInt(SCALE);

  return {
    actualUsdRateEtb: actualRate,
    shop2topupUsdRateEtb: shopRate,
    totalUsdDeposited: microToNumber(depositedMicro),
    totalActualInvestmentEtb: microToNumber((depositedMicro * actualMicro) / BigInt(SCALE)),
    currentShop2topupBalanceUsd: microToNumber(walletMicro),
    currentWalletValueEtb: microToNumber((walletMicro * actualMicro) / BigInt(SCALE)),
    totalSuccessfulSalesEtb: microToNumber(salesMicroEtb),
    totalUsdSpent: microToNumber(spentMicroUsd),
    totalActualProductCostsEtb: microToNumber(actualCostMicroEtb),
    totalShopRateProductCostsEtb: microToNumber(shopCostMicroEtb),
    actualGrossProfitEtb: microToNumber(salesMicroEtb - actualCostMicroEtb),
    shop2topupValuationProfitEtb: microToNumber(salesMicroEtb - shopCostMicroEtb),
    completedOrderCount: orders.length,
    depositTotalIsDerived: true,
  };
}
