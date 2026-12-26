import "server-only";

import prisma from "@/lib/prisma";
import { getAccount } from "@/lib/shop2topup";
import { sendTelegramHtml } from "@/lib/telegram";
import { EMOJI } from "@/bot/emoji";
import { invalidateProviderBalanceCache, toMicroUsd } from "@/lib/provider-balance";

/**
 * Low shop2topup wallet alerts.
 *
 * Thresholds (USD): 5 → 3 → 1.5. Each threshold alerts *once* per
 * crossing: we remember the highest threshold already alerted for in
 * this low-balance episode (in-memory; resets on redeploy — acceptable,
 * worst case is one repeat alert). When the wallet recovers above the
 * top threshold, the episode resets so a later dip alerts again.
 *
 * Call `checkLowBalanceAndAlertAdmins()` from the dashboard load, the
 * admin shop2topup page, and after successful orders — it is cheap
 * (cached account read) and de-duplicated.
 */

export const LOW_BALANCE_THRESHOLDS_USD = ["5", "3", "1.5"] as const;

let lastAlertedThresholdMicro: bigint | null = null;

export function resetLowBalanceAlertState(): void {
  lastAlertedThresholdMicro = null;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]!);
}

export function lowBalanceMessage(balanceUsd: string, thresholdUsd: string): string {
  const critical = toMicroUsd(balanceUsd) <= toMicroUsd("1.5");
  const icon = critical ? EMOJI.warning : EMOJI.wallet;
  return [
    `${icon} <b>Low shop2topup balance</b> ${EMOJI.bell}`,
    "",
    `${EMOJI.money} <b>Wallet:</b> <code>$${escapeHtml(balanceUsd)}</code> — below the $${escapeHtml(thresholdUsd)} alert level.`,
    `${EMOJI.info} New orders may fail or fall back to manual review until you top up the reseller wallet.`,
    "",
    `${EMOJI.shield} Please reload your shop2topup balance soon.`,
  ].join("\n");
}

/**
 * Reads the wallet (cached 10s in provider-balance) and, if it dropped
 * below a threshold we have not alerted for yet, messages every ADMIN.
 * Returns which threshold fired (or null). Never throws.
 */
export async function checkLowBalanceAndAlertAdmins(): Promise<{
  balanceUsd: string | null;
  alertedThresholdUsd: string | null;
  notifiedAdmins: number;
}> {
  try {
    const res = await getAccount();
    const account = (res as unknown as { account?: { wallet?: string } }).account;
    const wallet = account?.wallet;
    if (!wallet) return { balanceUsd: null, alertedThresholdUsd: null, notifiedAdmins: 0 };

    const balanceMicro = toMicroUsd(wallet);
    const thresholds = LOW_BALANCE_THRESHOLDS_USD.map((t) => ({ label: t, micro: toMicroUsd(t) }));

    // Recovered above the highest threshold → reset the episode.
    if (balanceMicro >= thresholds[0]!.micro) {
      lastAlertedThresholdMicro = null;
      return { balanceUsd: wallet, alertedThresholdUsd: null, notifiedAdmins: 0 };
    }

    // Lowest threshold the balance is at/below.
    const crossed = [...thresholds].reverse().find((t) => balanceMicro <= t.micro) ?? thresholds[thresholds.length - 1]!;
    if (lastAlertedThresholdMicro !== null && crossed.micro >= lastAlertedThresholdMicro) {
      return { balanceUsd: wallet, alertedThresholdUsd: null, notifiedAdmins: 0 };
    }

    const admins = await prisma.user.findMany({
      where: { role: "ADMIN" },
      select: { telegramId: true },
    });
    if (!admins.length) return { balanceUsd: wallet, alertedThresholdUsd: crossed.label, notifiedAdmins: 0 };

    const message = lowBalanceMessage(wallet, crossed.label);
    let notified = 0;
    for (const admin of admins) {
      if (await sendTelegramHtml(admin.telegramId, message)) notified += 1;
    }
    lastAlertedThresholdMicro = crossed.micro;
    invalidateProviderBalanceCache();
    return { balanceUsd: wallet, alertedThresholdUsd: crossed.label, notifiedAdmins: notified };
  } catch (error) {
    console.error("[low-balance] check failed", error);
    return { balanceUsd: null, alertedThresholdUsd: null, notifiedAdmins: 0 };
  }
}

/** Manual "send the low-balance alert to admins now" action (admin UI). */
export async function sendLowBalanceAlertNow(): Promise<{
  ok: boolean;
  balanceUsd: string | null;
  notifiedAdmins: number;
  error?: string;
}> {
  try {
    const res = await getAccount();
    const wallet = (res as unknown as { account?: { wallet?: string } }).account?.wallet ?? null;
    if (!wallet) return { ok: false, balanceUsd: null, notifiedAdmins: 0, error: "Couldn't read the shop2topup wallet." };
    const admins = await prisma.user.findMany({ where: { role: "ADMIN" }, select: { telegramId: true } });
    const message = lowBalanceMessage(wallet, "5");
    let notified = 0;
    for (const admin of admins) {
      if (await sendTelegramHtml(admin.telegramId, message)) notified += 1;
    }
    return { ok: true, balanceUsd: wallet, notifiedAdmins: notified };
  } catch (error) {
    return {
      ok: false,
      balanceUsd: null,
      notifiedAdmins: 0,
      error: error instanceof Error ? error.message : "Couldn't send the alert.",
    };
  }
}
