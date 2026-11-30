import type { Bot } from "grammy";
import prisma from "@/lib/prisma";
import { formatPrice } from "@/lib/utils";
import type { BotContext } from "../context";
import { navRow } from "../keyboards";
import { resetFlow } from "../session";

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
    await ctx.reply("📦 You haven't placed any orders yet.", {
      reply_markup: navRow(),
    });
    return;
  }

  const lines = ["📦 <b>Your recent orders</b>", ""];
  for (const o of orders) {
    lines.push(
      `🧾 <code>${o.reference}</code>\n` +
      `   ${humanStatus(o.status)} · ${formatPrice(Number(o.totalAmountEtb))} · ${o.createdAt.toLocaleDateString()}`,
    );
  }
  lines.push("", "Tap an order below to view details.");

  const kb = new (require("grammy").InlineKeyboard)();
  // inline buttons for last 5
  const recent = orders.slice(0, 5);
  for (const o of recent) {
    kb.text(`${o.reference.slice(-8)} · ${humanStatus(o.status)}`, `order:view:${o.id}`).row();
  }
  kb.text("🏠 Home", "nav:home");

  await ctx.reply(lines.join("\n"), {
    parse_mode: "HTML",
    reply_markup: kb,
  });
}

async function viewOrder(ctx: BotContext, orderId: string) {
  const user = ctx.state.user;
  if (!user) return;

  const order = await prisma.order.findFirst({
    where: { id: orderId, userId: user.id },
    include: { items: true, payment: true },
  });
  if (!order) {
    await ctx.reply("⚠️ Order not found.");
    return;
  }

  const lines = [
    `📦 <b>Order ${order.reference}</b>`,
    "",
    `Status: <b>${humanStatus(order.status)}</b>`,
    `Total: ${formatPrice(Number(order.totalAmountEtb))}`,
    `Placed: ${order.createdAt.toLocaleString()}`,
    "",
    "<b>Items:</b>",
  ];
  for (const i of order.items) {
    lines.push(`• ${i.productName} × ${i.quantity} — ${formatPrice(Number(i.unitPriceEtb) * i.quantity)}`);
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

  await ctx.reply(lines.join("\n"), {
    parse_mode: "HTML",
    reply_markup: navRow(),
  });
}

export function registerOrders(bot: Bot<BotContext>) {
  bot.command("orders", showOrders);
  bot.callbackQuery(/^order:view:(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await viewOrder(ctx, ctx.match[1]);
  });
}

function humanStatus(s: string) {
  return s.toLowerCase().split("_").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
}