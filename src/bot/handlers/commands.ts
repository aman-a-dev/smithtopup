import type { Bot } from "grammy";
import prisma from "@/lib/prisma";
import { SUPPORTLINK, CHANNELLINK, GROUPLINK } from "@/lib/constants";
import type { BotContext } from "../context";
import { replyMainMenu, inlineMainMenu, navRow } from "../keyboards";
import { resetFlow } from "../session";
import { sendAssetPhoto } from "../assets";
import { safeEditOrSend } from "../helpers/render";
import { EMOJI } from "../emoji";

const WELCOME_HTML = [
  `${EMOJI.crown} <b>Welcome to Smith TOPUP</b> ${EMOJI.gem}`,
  "",
  `${EMOJI.sparkles} <i>Gaming top-ups &amp; subscriptions</i>`,
  "",
  `${EMOJI.shoppingBag} <b>Products</b> — Browse available products`,
  `📦 <b>Orders</b> — View orders and order details`,
  `${EMOJI.star} <b>Favourites</b> — Your saved products`,
  `${EMOJI.money} <b>Payments</b> — Your payment history`,
  `👤 <b>Profile</b> — Account overview`,
  `${EMOJI.shield} <b>Support</b> — Contact customer assistance`,
  "",
  `${EMOJI.bell} Channel: ${CHANNELLINK}`,
  `👥 Group: ${GROUPLINK}`,
  `${EMOJI.shield} Support: ${SUPPORTLINK}`,
  "",
  `${EMOJI.bolt} ፈጣን አውቶሜትድ አቅርቦት እና 100% ዋስትና ያለው አገልግሎት።`,
].join("\n");

async function showWelcome(ctx: BotContext) {
  resetFlow(ctx);
  const sent = await sendAssetPhoto(ctx, "hero.png", WELCOME_HTML, {
    parse_mode: "HTML",
    reply_markup: inlineMainMenu(),
  });
  if (!sent) {
    await ctx.reply(WELCOME_HTML, {
      parse_mode: "HTML",
      reply_markup: inlineMainMenu(),
    });
  }
  await ctx.reply("Choose an option below 👇", { reply_markup: replyMainMenu });
}

async function showHome(ctx: BotContext) {
  resetFlow(ctx);
  await safeEditOrSend(
    ctx,
    `🏠 <b>Main Menu</b>\n\n${EMOJI.sparkles} What would you like to do?`,
    inlineMainMenu(),
  );
}

async function handleCancel(ctx: BotContext) {
  resetFlow(ctx);
  const hadFlow = Boolean(ctx.session.flow);
  await ctx.reply(
    hadFlow ? "❌ Canceled. Back to the main menu." : "🏠 Main menu.",
    { reply_markup: replyMainMenu },
  );
}

async function showSupport(ctx: BotContext) {
  resetFlow(ctx);
  await safeEditOrSend(
    ctx,
    [
      `💬 <b>Support</b>`,
      "",
      "We're here to help with any question or issue.",
      "",
      `${EMOJI.flower} Direct support: ${SUPPORTLINK}`,
      `${EMOJI.bell} Channel: ${CHANNELLINK}`,
      `👥 Group: ${GROUPLINK}`,
    ].join("\n"),
    navRow(),
  );
}

async function showProfile(ctx: BotContext) {
  resetFlow(ctx);
  const user = ctx.state.user;
  if (!user) {
    await safeEditOrSend(
      ctx,
      "⚠️ Couldn't load your profile. Try /start again.",
      navRow(),
    );
    return;
  }

  const [orderCount, favCount, paymentCount] = await Promise.all([
    prisma.order.count({ where: { userId: user.id } }),
    prisma.favourite.count({ where: { userId: user.id } }),
    prisma.payment.count({ where: { order: { userId: user.id } } }),
  ]);

  await safeEditOrSend(
    ctx,
    [
      `👤 <b>Your Profile</b>`,
      "",
      `🆔 Telegram ID: <code>${user.telegramId}</code>`,
      user.username ? `🔗 @${user.username}` : null,
      user.name ? `📝 Name: ${user.name}` : null,
      "",
      `📦 Orders: ${orderCount}`,
      `${EMOJI.star} Favourites: ${favCount}`,
      `${EMOJI.money} Payments: ${paymentCount}`,
      "",
      `${EMOJI.calendar} Joined: ${user.createdAt.toLocaleDateString()}`,
    ]
      .filter(Boolean)
      .join("\n"),
    navRow(),
  );
}

export function registerCommands(bot: Bot<BotContext>) {
  bot.command("start", showWelcome);
  bot.command("menu", showHome);
  bot.command("cancel", handleCancel);
  bot.command("support", showSupport);
  bot.command("profile", showProfile);
  bot.command("help", showWelcome);
}

export { showHome, showWelcome, showSupport, showProfile };