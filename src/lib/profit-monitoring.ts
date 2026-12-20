import "server-only";

import prisma from "@/lib/prisma";

const SCALE = BigInt(1_000_000);
const CENTS = BigInt(100);

type Micro = bigint;
function micro(value: unknown): Micro {
  const raw = String(value ?? "0").trim();
  if (!raw) return BigInt(0);
  const [whole, fraction = ""] = raw.split(".");
  const negative = whole.startsWith("-");
  const absWhole = negative ? whole.slice(1) : whole;
  const result = BigInt(absWhole || "0") * SCALE + BigInt((fraction + "000000").slice(0, 6));
  return negative ? -result : result;
}
function etb(value: Micro): number {
  return Number(value) / Number(SCALE);
}
function usd(value: Micro): number {
  return Number(value) / Number(SCALE);
}
function rate(name: string, fallback: string): Micro {
  return micro(process.env[name] ?? fallback);
}

export interface ProfitMonitoring {
  actualUsdRateEtb: number;
  shop2topupUsdRateEtb: number;
  totalUsdDeposited: number;
  totalActualInvestmentEtb: number;
  currentShop2topupBalanceUsd: number;
  totalSuccessfulSalesEtb: number;
  totalUsdSpent: number;
  totalActualProductCostsEtb: number;
  actualGrossProfitEtb: number;
  shop2topupValuationProfitEtb: number;
  depositTotalIsDerived: true;
}

/**
 * Uses only existing orders, order items, product snapshots, and live wallet.
 * COMPLETED is the only settled successful sale; failed/cancelled/refunded and
 * partial-refund orders are intentionally excluded.
 */
export async function getProfitMonitoring(): Promise<ProfitMonitoring> {
  const actualRate = rate("ACTUAL_USD_RATE_ETB", "197");
  const shopRate = rate("SHOP2TOPUP_USD_RATE_ETB", "200");
  const [account, orders] = await Promise.all([
    import("@/lib/shop2topup").then(async ({ getAccount }) => {
      const response = await getAccount();
      return (response as unknown as { account: { wallet: string } }).account;
    }),
    prisma.order.findMany({
      where: { status: "COMPLETED" },
      select: {
        totalAmountEtb: true,
        items: {
          select: {
            quantity: true,
            unitPriceEtb: true,
            providerChargedUsd: true,
            providerUnitPriceUsd: true,
            expectedUnitPriceUsd: true,
            product: { select: { providerPriceUsd: true } },
          },
        },
      },
    }),
  ]);

  let salesCents = BigInt(0);
  let spentUsd = BigInt(0);
  for (const order of orders) {
    salesCents += micro(order.totalAmountEtb) / (SCALE / CENTS);
    for (const item of order.items) {
      const charged = item.providerChargedUsd ??
        (item.providerUnitPriceUsd ?? item.expectedUnitPriceUsd ?? item.product.providerPriceUsd);
      if (charged == null) continue;
      spentUsd += micro(charged) * BigInt(item.quantity);
    }
  }

  const walletUsd = micro(account.wallet);
  const actualCostCents = (spentUsd * actualRate) / SCALE / (SCALE / CENTS);
  const valuationCostCents = (spentUsd * shopRate) / SCALE / (SCALE / CENTS);
  const depositedUsd = walletUsd + spentUsd;

  return {
    actualUsdRateEtb: usd(actualRate),
    shop2topupUsdRateEtb: usd(shopRate),
    totalUsdDeposited: usd(depositedUsd),
    totalActualInvestmentEtb: etb(depositedUsd * actualRate / SCALE),
    currentShop2topupBalanceUsd: usd(walletUsd),
    totalSuccessfulSalesEtb: etb(salesCents * (SCALE / CENTS)),
    totalUsdSpent: usd(spentUsd),
    totalActualProductCostsEtb: etb(actualCostCents * (SCALE / CENTS)),
    actualGrossProfitEtb: etb((salesCents - actualCostCents) * (SCALE / CENTS)),
    shop2topupValuationProfitEtb: etb((salesCents - valuationCostCents) * (SCALE / CENTS)),
    depositTotalIsDerived: true,
  };
}
