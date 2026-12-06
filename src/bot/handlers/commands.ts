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
  `${EMOJI.crown} <b>Welcome to Smith Top Up</b> ${EMOJI.logo}`,
  "",
  `${EMOJI.sparkles} <b>Gaming top-ups &amp; subscriptions</b>`,
  "",
  `${EMOJI.shoppingBag} <b>Products — Browse available products</b>`,
  `${EMOJI.gem} <b>Orders — View orders and order details</b>`,
  `${EMOJI.star} <b>Favourites — Your saved products</b>`,
  `${EMOJI.money} <b>Payments — Your payment history</b>`,
  `👤 <b>Profile — Account overview</b>`,
  `${EMOJI.shield} <b>Support — Contact customer assistance</b>`,
  "",
  `${EMOJI.bell} <b>Channel: ${CHANNELLINK}</b>`,
  `👥 <b>Group: ${GROUPLINK}</b>`,
  `${EMOJI.shield} <b>Support: ${SUPPORTLINK}</b>`,
  "",
  `<b>${EMOJI.bolt} ፈጣን አውቶሜትድ አቅርቦት እና 100% ዋስትና ያለው አገልግሎት።</b>`,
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
  await ctx.reply(`<b>Choose an option below</b> 👇`, {
    parse_mode: "HTML",
    reply_markup: replyMainMenu,
  });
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
    hadFlow ? `❌ <b>Canceled. Back to the main menu.</b>` : `🏠 <b>Main menu.</b>`,
    { parse_mode: "HTML", reply_markup: replyMainMenu },
  );
}

async function showSupport(ctx: BotContext) {
  resetFlow(ctx);
  await safeEditOrSend(
    ctx,
    [
      `💬 <b>Support</b>`,
      "",
      `<b>We're here to help with any question or issue.</b>`,
      "",
      `${EMOJI.flower} <b>Direct support: ${SUPPORTLINK}</b>`,
      `${EMOJI.bell} <b>Channel: ${CHANNELLINK}</b>`,
      `👥 <b>Group: ${GROUPLINK}</b>`,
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
      `⚠️ <b>Couldn't load your profile. Try /start again.</b>`,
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
      `🆔 <b>Telegram ID: ${user.telegramId}</b>`,
      user.username ? `🔗 <b>@${user.username}</b>` : null,
      user.name ? `📝 <b>Name: ${user.name}</b>` : null,
      "",
      `📦 <b>Orders: ${orderCount}</b>`,
      `${EMOJI.star} <b>Favourites: ${favCount}</b>`,
      `${EMOJI.money} <b> Payments: ${paymentCount}</b>`,
      "",
      `${EMOJI.calendar} <b>Joined: ${user.createdAt.toLocaleDateString()}</b>`,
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