import "server-only";

import { EMOJI } from "@/bot/emoji";
import { countTelegramCharacters, premiumEmojiTag, sanitizeTelegramHtml } from "@/lib/telegram-format";

export { countTelegramCharacters, premiumEmojiTag, sanitizeTelegramHtml };
import prisma from "@/lib/prisma";
import type { ManualOrderStatus, OrderStatus } from "@/generated/prisma/enums";

const BOT_API = "https://api.telegram.org/bot";
export type PremiumEmojiOption = { key: string; label: string; value: string };

/** Count the fallback glyph inside a premium emoji tag, not the tag markup. */

/** Preserve only Telegram premium emoji tags; escape all other user HTML. */


export async function sendTelegramHtml(chatId: string, html: string): Promise<boolean> {
  const token = process.env.BOT_TOKEN;
  if (!token) return false;
  try {
    const response = await fetch(`${BOT_API}${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: html, parse_mode: "HTML" }),
    });
    return response.ok;
  } catch (error) {
    console.error("[telegram] notification failed", error);
    return false;
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]!);
}

const STATUS_COPY: Record<OrderStatus, { icon: string; title: string; detail: string }> = {
  AWAITING_PAYMENT: { icon: EMOJI.clock, title: "Payment required", detail: "Please complete payment to continue." },
  PAID: { icon: EMOJI.check, title: "Payment confirmed", detail: "Your order is queued for fulfilment." },
  PROCESSING: { icon: EMOJI.bolt, title: "Order processing", detail: "Your top-up is being delivered." },
  MANUAL_REVIEW: { icon: EMOJI.warning, title: "Order under review", detail: "Our team is checking your order." },
  COMPLETED: { icon: EMOJI.party, title: "Order completed", detail: "Your product has been delivered successfully." },
  FAILED: { icon: EMOJI.cross, title: "Order failed", detail: "We could not complete this order. Please contact support if needed." },
  CANCELLED: { icon: EMOJI.cross, title: "Order cancelled", detail: "This order will not be fulfilled." },
  REFUNDED: { icon: EMOJI.money, title: "Order refunded", detail: "This order was refunded." },
  PARTIALLY_REFUNDED: { icon: EMOJI.warning, title: "Order partially refunded", detail: "Part of this order was refunded." },
};

/** Notify only when a persisted order status actually changes. */
export async function notifyOrderStatusChange(orderId: string, status: OrderStatus, previousStatus?: OrderStatus | null) {
  if (previousStatus === status) return;
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { reference: true, user: { select: { telegramId: true } } },
  });
  if (!order) return;
  const copy = STATUS_COPY[status];
  await sendTelegramHtml(
    order.user.telegramId,
    `${copy.icon} <b>${copy.title}</b>\n\n${EMOJI.file} <b>Order:</b> <code>${escapeHtml(order.reference)}</code>\n${copy.detail}`,
  );
}

export async function notifyReferralUpdate(inviterTelegramId: string, invitedName?: string | null) {
  const who = invitedName ? ` ${escapeHtml(invitedName)}` : "";
  await sendTelegramHtml(
    inviterTelegramId,
    `${EMOJI.gift} <b>Referral update</b>\n\nA new user${who} joined using your referral link. ${EMOJI.money} Your referral reward has been added to your balance.`,
  );
}

// ─────────────────────────────────────────────
// Manual orders (fulfilled by an admin by hand)
// ─────────────────────────────────────────────

const MANUAL_STATUS_COPY: Record<ManualOrderStatus, { icon: string; title: string; detail: string }> = {
  AWAITING_PAYMENT: { icon: EMOJI.clock, title: "Payment required", detail: "Please complete payment so we can start your manual top-up." },
  PAID: { icon: EMOJI.check, title: "Payment confirmed", detail: "Payment received. Our team will process your manual top-up shortly." },
  PROCESSING: { icon: EMOJI.bolt, title: "Manual top-up in progress", detail: "Our team is working on your order now." },
  COMPLETED: { icon: EMOJI.party, title: "Manual order completed", detail: "Your manual top-up is done. Enjoy!" },
  FAILED: { icon: EMOJI.cross, title: "Manual order failed", detail: "We could not complete this order. Please contact support." },
  REFUNDED: { icon: EMOJI.money, title: "Manual order refunded", detail: "This manual order was refunded." },
};

export async function notifyManualOrderStatusChange(
  manualOrderId: string,
  status: ManualOrderStatus,
  previousStatus?: ManualOrderStatus | null,
) {
  if (previousStatus === status) return;
  const order = await prisma.manualOrder.findUnique({
    where: { id: manualOrderId },
    select: {
      reference: true,
      productName: true,
      user: { select: { telegramId: true } },
    },
  });
  if (!order) return;
  const copy = MANUAL_STATUS_COPY[status];
  await sendTelegramHtml(
    order.user.telegramId,
    `${copy.icon} <b>${copy.title}</b>\n\n${EMOJI.file} <b>Order:</b> <code>${escapeHtml(order.reference)}</code>\n${EMOJI.box} <b>Product:</b> ${escapeHtml(order.productName)}\n${copy.detail}`,
  );
}

/** Tell every admin a new paid manual order needs fulfilling. */
export async function notifyAdminsNewManualOrder(manualOrderId: string) {
  const order = await prisma.manualOrder.findUnique({
    where: { id: manualOrderId },
    select: {
      reference: true,
      productName: true,
      totalAmountEtb: true,
      user: { select: { name: true, username: true, telegramId: true } },
    },
  });
  if (!order) return;
  const admins = await prisma.user.findMany({
    where: { role: "ADMIN" },
    select: { telegramId: true },
  });
  const who = order.user.name ?? (order.user.username ? `@${order.user.username}` : order.user.telegramId);
  const message = [
    `${EMOJI.bell} <b>New paid manual order</b>`,
    "",
    `${EMOJI.file} <b>Order:</b> <code>${escapeHtml(order.reference)}</code>`,
    `${EMOJI.box} <b>Product:</b> ${escapeHtml(order.productName)}`,
    `${EMOJI.money} <b>Total:</b> ${escapeHtml(String(order.totalAmountEtb))} ETB`,
    `${EMOJI.profile} <b>Customer:</b> ${escapeHtml(who)}`,
    "",
    `${EMOJI.info} Open Admin → Manual orders to fulfil it.`,
  ].join("\n");
  for (const admin of admins) {
    await sendTelegramHtml(admin.telegramId, message);
  }
}
