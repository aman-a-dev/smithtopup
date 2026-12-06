import type { Bot } from "grammy";
import { InlineKeyboard } from "grammy";
import prisma from "@/lib/prisma";
import { formatPrice } from "@/lib/utils";
import type { BotContext } from "../context";
import { navRow } from "../keyboards";
import { resetFlow } from "../session";
import { safeEditOrSend } from "../helpers/render";
import { EMOJI } from "../emoji";

export async function showOrders(ctx: BotContext) {
  resetFlow(ctx);
  const user = ctx.state.user;
  if (!user) return;

  const orders = await prisma.order.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 10,
    include: { items: true, payment: true },
  });

  if (!orders.length) {
    await safeEditOrSend(
      ctx,
      `📦 <b>You haven't placed any orders yet.</b>`,
      navRow(),
    );
    return;
  }

  const lines = [`📦 <b>Your recent orders</b>`, ""];
  for (const o of orders) {
    lines.push(
      `🧾 <code>${o.reference}</code>\n` +
      `   ${humanStatus(o.status)} · ${formatPrice(Number(o.totalAmountEtb))} · ${o.createdAt.toLocaleDateString()}`,
    );
  }
  lines.push("", `${EMOJI.eyes} Tap an order below to view details.`);

  const kb = new InlineKeyboard();
  const recent = orders.slice(0, 5);
  for (const o of recent) {
    kb.text(
      `${o.reference.slice(-8)} · ${humanStatus(o.status)}`,
      `order:view:${o.id}`,
    ).row();
  }
  kb.text("🏠 Home", "nav:home");

  await safeEditOrSend(ctx, lines.join("\n"), kb);
}

async function viewOrder(ctx: BotContext, orderId: string) {
  const user = ctx.state.user;
  if (!user) return;

  const order = await prisma.order.findFirst({
    where: { id: orderId, userId: user.id },
    include: { items: true, payment: true },
  });
  if (!order) {
    await safeEditOrSend(ctx, `<b>⚠️ Order not found.</b>`, navRow());
    return;
  }

  const lines = [
    `📦 <b>Order ${order.reference}</b>`,
    "",
    `<b>Status: ${humanStatus(order.status)}</b>`,
    `${EMOJI.money} Total: ${formatPrice(Number(order.totalAmountEtb))}`,
    `${EMOJI.calendar} Placed: ${order.createdAt.toLocaleString()}`,
    "",
    "<b>Items:</b>",
  ];
  for (const i of order.items) {
    lines.push(
      `• ${i.productName} × ${i.quantity} — ${formatPrice(Number(i.unitPriceEtb) * i.quantity)}`,
    );
    if (i.playerName) lines.push(`  Player: ${i.playerName}`);
    if (i.playerId) lines.push(`  ID: ${i.playerId}`);
  }
  if (order.payment) {
    lines.push(
      "",
      `<b>Payment:</b> ${humanStatus(order.payment.status)}`,
      `Receipt: <code>${order.payment.receiptReference}</code>`,
    );
    if (order.payment.verifiedAt) {
      lines.push(`Verified: ${order.payment.verifiedAt.toLocaleString()}`);
    }
  }

  await safeEditOrSend(ctx, lines.join("\n"), navRow());
}

export function registerOrders(bot: Bot<BotContext>) {
  bot.command("orders", showOrders);
  bot.callbackQuery(/^order:view:(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await viewOrder(ctx, ctx.match[1]);
  });
}

function humanStatus(s: string) {
  return s
    .toLowerCase()
    .split("_")
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");
}