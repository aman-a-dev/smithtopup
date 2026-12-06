import type { Bot } from "grammy";
import { InlineKeyboard } from "grammy";
import prisma from "@/lib/prisma";
import { formatPrice } from "@/lib/utils";
import type { BotContext } from "../context";
import { navRow } from "../keyboards";
import { resetFlow } from "../session";
import { safeEditOrSend } from "../helpers/render";
import { EMOJI, EMOJI_ID } from "../emoji";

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
      `${EMOJI.box} <b>You haven't placed any orders yet.</b>`,
      navRow(),
    );
    return;
  }

  const lines = [`${EMOJI.box} <b>Your recent orders</b>`, ""];
  for (const o of orders) {
    lines.push(
      `${EMOJI.file} <code>${o.reference}</code>\n` +
      `   <b>${humanStatus(o.status)}</b> · ${formatPrice(Number(o.totalAmountEtb))} · ${o.createdAt.toLocaleDateString()}`,
    );
  }
  lines.push(
    "",
    `${EMOJI.sparkles} <b>Tap an order below to view details.</b>`,
  );

  const kb = new InlineKeyboard();
  for (const o of orders.slice(0, 5)) {
    kb.text(
      `${o.reference.slice(-8)} · ${humanStatus(o.status)}`,
      `order:view:${o.id}`,
    )
      .icon(EMOJI_ID.box)
      .row();
  }
  kb.text("Home", "nav:home").icon(EMOJI_ID.home);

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
    await safeEditOrSend(
      ctx,
      `${EMOJI.warning} <b>Order not found.</b>`,
      navRow(),
    );
    return;
  }

  const lines = [
    `${EMOJI.box} <b>Order ${order.reference}</b>`,
    "",
    `${EMOJI.sparkles} <b>Status:</b> ${humanStatus(order.status)}`,
    `${EMOJI.money} <b>Total:</b> ${formatPrice(Number(order.totalAmountEtb))}`,
    `${EMOJI.calendar} <b>Placed:</b> ${order.createdAt.toLocaleString()}`,
    "",
    `${EMOJI.stats} <b>Items:</b>`,
  ];
  for (const i of order.items) {
    lines.push(
      `${EMOJI.box} ${i.productName} × ${i.quantity} — <b>${formatPrice(Number(i.unitPriceEtb) * i.quantity)}</b>`,
    );
    if (i.playerName) {
      lines.push(`   ${EMOJI.profile} <b>Player:</b> ${i.playerName}`);
    }
    if (i.playerId) {
      lines.push(`   ${EMOJI.tag} <b>ID:</b> <code>${i.playerId}</code>`);
    }
  }
  if (order.payment) {
    lines.push(
      "",
      `${EMOJI.money} <b>Payment:</b> ${humanStatus(order.payment.status)}`,
      `${EMOJI.file} <b>Receipt:</b> <code>${order.payment.receiptReference}</code>`,
    );
    if (order.payment.verifiedAt) {
      lines.push(
        `${EMOJI.check} <b>Verified:</b> ${order.payment.verifiedAt.toLocaleString()}`,
      );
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