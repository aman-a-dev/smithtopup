import type { Bot } from "grammy";
import { InlineKeyboard } from "grammy";
import prisma from "@/lib/prisma";
import { formatPrice } from "@/lib/utils";
import type { BotContext } from "../context";
import { navRow } from "../keyboards";
import { resetFlow } from "../session";
import { safeEditOrSend } from "../helpers/render";
import { EMOJI, EMOJI_ID } from "../emoji";
import { humanStatus } from "../helpers/format";
import { setFlow } from "../session";
import { cancelAwaitingOrderBot } from "@/actions/bot";
import { cancelAwaitingManualOrderBot } from "@/actions/manual-bot";
import { paymentMethodKeyboard } from "../keyboards";
import { PAYMENTNAME, PAYMENTNUMBER } from "@/lib/constants";

export async function showOrders(ctx: BotContext) {
  resetFlow(ctx);
  const user = ctx.state.user;
  if (!user) return;

  const [orders, manualOrders] = await Promise.all([
    prisma.order.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 10,
      include: { items: true, payment: true },
    }),
    prisma.manualOrder.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 10,
      include: { payment: true },
    }),
  ]);

  if (!orders.length && !manualOrders.length) {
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

  if (manualOrders.length) {
    lines.push("", `${EMOJI.sparkles} <b>Manual orders</b>`, "");
    for (const m of manualOrders) {
      lines.push(
        `${EMOJI.file} <code>${m.reference}</code> · ${m.productName} × ${m.quantity}\n` +
        `   <b>${humanStatus(m.status)}</b> · ${formatPrice(Number(m.totalAmountEtb))} · ${m.createdAt.toLocaleDateString()}`,
      );
    }
  }

  const kb = new InlineKeyboard();
  for (const m of manualOrders.slice(0, 3)) {
    kb.text(`Manual ${m.reference.slice(-8)} · ${humanStatus(m.status)}`, `manualorder:view:${m.id}`).icon(EMOJI_ID.box).row();
  }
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

  const keyboard = new InlineKeyboard();
  if (order.status === "AWAITING_PAYMENT" && !order.payment) {
    keyboard.text("Continue payment", `order:pay:${order.id}`).row();
    keyboard.text("Cancel order", `order:cancel:${order.id}`).row();
  }
  keyboard.text("Back to orders", "menu:orders").icon(EMOJI_ID.orders)
    .text("Home", "nav:home").icon(EMOJI_ID.home);
  await safeEditOrSend(ctx, lines.join("\n"), keyboard);
}

async function resumePayment(ctx: BotContext, orderId: string) {
  const user = ctx.state.user;
  if (!user) return;
  const order = await prisma.order.findFirst({
    where: { id: orderId, userId: user.id, status: "AWAITING_PAYMENT", payment: null },
  });
  if (!order) {
    await safeEditOrSend(ctx, `${EMOJI.warning} <b>This order is no longer awaiting payment.</b>`, navRow());
    return;
  }
  setFlow(ctx, {
    step: "enter-receipt",
    pendingOrderId: order.id,
    pendingOrderReference: order.reference,
    pendingAmountEtb: Number(order.totalAmountEtb),
  });
  const keyboard = new InlineKeyboard()
    .text("Payment guide", "payment:guide").row()
    .text("View orders", "menu:orders").icon(EMOJI_ID.orders)
    .text("Home", "nav:home").icon(EMOJI_ID.home);
  await safeEditOrSend(ctx, [
    `${EMOJI.diamond} <b>Continue payment</b>`,
    "",
    `<b>Order ref:</b> <code>${order.reference}</code>`,
    `<b>Pay ${formatPrice(Number(order.totalAmountEtb))} or more (extra is a tip).</b>`,
    "",
    `Receiver: <code>${PAYMENTNUMBER}</code> — <b>${PAYMENTNAME.join(" or ")}</b>.`,
    `After paying with Telebirr, COOPay Ebirr, or Kaafi Ebirr, paste the payment message or receipt URL here.`,
  ].join("\n"), keyboard);
}

async function confirmCancelOrder(ctx: BotContext, orderId: string) {
  const user = ctx.state.user;
  if (!user) return;
  const order = await prisma.order.findFirst({
    where: { id: orderId, userId: user.id, status: "AWAITING_PAYMENT", payment: null },
    select: { id: true, reference: true },
  });
  if (!order) {
    await safeEditOrSend(ctx, `${EMOJI.warning} <b>This order is no longer eligible for cancellation.</b>`, navRow());
    return;
  }
  const keyboard = new InlineKeyboard()
    .text("Yes, delete order", `order:delete:${order.id}`)
    .text("Keep order", `order:view:${order.id}`);
  await safeEditOrSend(ctx, `${EMOJI.warning} <b>Delete unpaid order ${order.reference}?</b> This cannot be undone.`, keyboard);
}


async function viewManualOrder(ctx: BotContext, orderId: string) {
  const user = ctx.state.user;
  if (!user) return;
  const order = await prisma.manualOrder.findFirst({ where: { id: orderId, userId: user.id }, include: { payment: true } });
  if (!order) { await safeEditOrSend(ctx, `${EMOJI.warning} <b>Manual order not found.</b>`, navRow()); return; }
  const lines = [
    `${EMOJI.sparkles} <b>Manual order ${order.reference}</b>`, "",
    `${EMOJI.box} <b>${order.productName}</b> × ${order.quantity}`,
    `${EMOJI.money} <b>Total:</b> ${formatPrice(Number(order.totalAmountEtb))}`,
    `${EMOJI.sparkles} <b>Status:</b> ${humanStatus(order.status)}`,
    `${EMOJI.calendar} <b>Placed:</b> ${order.createdAt.toLocaleString()}`,
  ];
  if (order.email) lines.push(`${EMOJI.file} <b>Email:</b> ${order.email}`);
  if (order.username) lines.push(`${EMOJI.profile} <b>Username:</b> ${order.username}`);
  if (order.payment) lines.push("", `${EMOJI.money} <b>Payment:</b> ${humanStatus(order.payment.status)}`);
  const keyboard = new InlineKeyboard();
  if (order.status === "AWAITING_PAYMENT" && !order.payment) {
    keyboard.text("Continue payment", `manualorder:pay:${order.id}`).row();
    keyboard.text("Cancel order", `manualorder:cancel:${order.id}`).row();
  }
  keyboard.text("Back to orders", "menu:orders").icon(EMOJI_ID.orders).text("Home", "nav:home").icon(EMOJI_ID.home);
  await safeEditOrSend(ctx, lines.join("\n"), keyboard);
}

async function resumeManualPayment(ctx: BotContext, orderId: string) {
  const user = ctx.state.user;
  if (!user) return;
  const order = await prisma.manualOrder.findFirst({ where: { id: orderId, userId: user.id, status: "AWAITING_PAYMENT", payment: null } });
  if (!order) { await safeEditOrSend(ctx, `${EMOJI.warning} <b>This manual order is no longer awaiting payment.</b>`, navRow()); return; }
  setFlow(ctx, { step: "choose-payment-method", isManual: true, pendingManualOrderId: order.id, pendingManualOrderReference: order.reference, pendingAmountEtb: Number(order.totalAmountEtb), manualProductName: order.productName });
  await safeEditOrSend(ctx, [
    `${EMOJI.diamond} <b>Continue payment — manual order</b>`, "",
    `<b>Order ref:</b> <code>${order.reference}</code>`,
    `<b>Pay ${formatPrice(Number(order.totalAmountEtb))} or more (extra is a tip).</b>`, "",
    `Receiver: <code>${PAYMENTNUMBER}</code> — <b>${PAYMENTNAME.join(" or ")}</b>.`,
    `Choose your bank below, pay, then paste the payment message or receipt URL here.`,
  ].join("\n"), paymentMethodKeyboard(null));
}

export function registerOrders(bot: Bot<BotContext>) {
  bot.command("orders", showOrders);
  bot.callbackQuery(/^order:view:(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await viewOrder(ctx, ctx.match[1]);
  });
  bot.callbackQuery(/^order:pay:(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await resumePayment(ctx, ctx.match[1]);
  });
  bot.callbackQuery(/^order:cancel:(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await confirmCancelOrder(ctx, ctx.match[1]);
  });
  bot.callbackQuery(/^manualorder:view:(.+)$/, async (ctx) => { await ctx.answerCallbackQuery(); await viewManualOrder(ctx, ctx.match[1]); });
  bot.callbackQuery(/^manualorder:pay:(.+)$/, async (ctx) => { await ctx.answerCallbackQuery(); await resumeManualPayment(ctx, ctx.match[1]); });
  bot.callbackQuery(/^manualorder:cancel:(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const user = ctx.state.user;
    if (!user) return;
    const order = await prisma.manualOrder.findFirst({ where: { id: ctx.match[1], userId: user.id, status: "AWAITING_PAYMENT", payment: null }, select: { id: true, reference: true } });
    if (!order) { await safeEditOrSend(ctx, `${EMOJI.warning} <b>This manual order is no longer eligible for cancellation.</b>`, navRow()); return; }
    const keyboard = new InlineKeyboard().text("Yes, delete order", `manualorder:delete:${order.id}`).text("Keep order", `manualorder:view:${order.id}`);
    await safeEditOrSend(ctx, `${EMOJI.warning} <b>Delete unpaid manual order ${order.reference}?</b> This cannot be undone.`, keyboard);
  });
  bot.callbackQuery(/^manualorder:delete:(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const user = ctx.state.user;
    if (!user) return;
    const deleted = await cancelAwaitingManualOrderBot({ orderId: ctx.match[1], userId: user.id });
    await safeEditOrSend(ctx, deleted ? `${EMOJI.check} <b>Unpaid manual order deleted.</b>` : `${EMOJI.warning} <b>Order not found or no longer eligible.</b>`, navRow());
  });
  bot.callbackQuery(/^order:delete:(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const user = ctx.state.user;
    if (!user) return;
    const deleted = await cancelAwaitingOrderBot({ orderId: ctx.match[1], userId: user.id });
    await safeEditOrSend(
      ctx,
      deleted ? `${EMOJI.check} <b>Unpaid order deleted.</b>` : `${EMOJI.warning} <b>Order not found or no longer eligible for deletion.</b>`,
      navRow(),
    );
  });
}
