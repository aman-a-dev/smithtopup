import { InlineKeyboard, type Bot } from "grammy";
import prisma from "@/lib/prisma";
import { SUPPORTLINK, CHANNELLINK, GROUPLINK } from "@/lib/constants";
import type { BotContext } from "../context";
import { replyMainMenu, inlineMainMenu, navRow } from "../keyboards";
import { resetFlow } from "../session";
import { sendAssetPhoto } from "../assets";
import { safeEditOrSend } from "../helpers/render";
import { EMOJI } from "../emoji";
import { getReferralBotUsername } from "@/lib/referrals";
import { REFERRAL_REWARD_ETB } from "@/lib/constants";

function escapeHtml(value: string) {
  const replacements: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };
  return value.replace(/[&<>"']/g, (character) => replacements[character]);
}

const WELCOME_HTML = [
  `${EMOJI.crown} <b>Welcome to Smith Top Up</b> ${EMOJI.logo}`,
  "",
  `${EMOJI.sparkles} <b>Gaming top-ups & subscriptions</b>`,
  "",
  `${EMOJI.shoppingBag} <b>Products</b> — Browse available products`,
  `${EMOJI.box} <b>Orders</b> — View orders and order details`,
  `${EMOJI.star} <b>Favourites</b> — Your saved products`,
  `${EMOJI.money} <b>Payments</b> — Your payment history`,
  `${EMOJI.profile} <b>Profile</b> — Account overview`,
  `${EMOJI.shield} <b>Support</b> — Contact customer assistance`,
  "",
  `${EMOJI.bell} <b>Channel:</b> ${CHANNELLINK}`,
  `${EMOJI.people} <b>Group:</b> ${GROUPLINK}`,
  `${EMOJI.shield} <b>Support:</b> ${SUPPORTLINK}`,
  "",
  `${EMOJI.bolt} <b>ፈጣን አውቶሜትድ አቅርቦት እና 100% ዋስትና ያለው አገልግሎት።</b>`,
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
  await ctx.reply(`${EMOJI.sparkles} <b>Choose an option below</b>`, {
    parse_mode: "HTML",
    reply_markup: replyMainMenu,
  });
}

async function showHome(ctx: BotContext) {
  resetFlow(ctx);
  await safeEditOrSend(
    ctx,
    `${EMOJI.home} <b>Main Menu</b>\n\n${EMOJI.sparkles} <b>What would you like to do?</b>`,
    inlineMainMenu(),
  );
}

async function handleCancel(ctx: BotContext) {
  resetFlow(ctx);
  const hadFlow = Boolean(ctx.session.flow);
  await ctx.reply(
    hadFlow
      ? `${EMOJI.cross} <b>Canceled. Back to the main menu.</b>`
      : `${EMOJI.home} <b>Main menu.</b>`,
    { parse_mode: "HTML", reply_markup: replyMainMenu },
  );
}

async function showSupport(ctx: BotContext) {
  resetFlow(ctx);
  await safeEditOrSend(
    ctx,
    [
      `${EMOJI.megaphone} <b>Support</b>`,
      "",
      `<b>We're here to help with any question or issue.</b>`,
      "",
      `${EMOJI.shield} <b>Direct support:</b> ${SUPPORTLINK}`,
      `${EMOJI.bell} <b>Channel:</b> ${CHANNELLINK}`,
      `${EMOJI.people} <b>Group:</b> ${GROUPLINK}`,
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
      `${EMOJI.warning} <b>Couldn't load your profile. Try /start again.</b>`,
      navRow(),
    );
    return;
  }

  const [orderCount, favCount, paymentCount, referrals, referralCount] = await Promise.all([
    prisma.order.count({ where: { userId: user.id } }),
    prisma.favourite.count({ where: { userId: user.id } }),
    prisma.payment.count({ where: { order: { userId: user.id } } }),
    prisma.user.findMany({
      where: { referredById: user.id },
      orderBy: { createdAt: "desc" },
      take: 15,
      select: { name: true, username: true, createdAt: true },
    }),
    prisma.user.count({ where: { referredById: user.id } }),
  ]);

  const referralLink = `https://t.me/${getReferralBotUsername()}?startapp=${encodeURIComponent(user.telegramId)}`;
  const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(referralLink)}&text=${encodeURIComponent("Join me on Smith Top Up!")}`;
  const referralLines = referrals.map((referral) => {
    const name = referral.name || (referral.username ? `@${referral.username}` : "Telegram user");
    return `• ${escapeHtml(name)} — ${referral.createdAt.toLocaleDateString()}`;
  });

  await safeEditOrSend(
    ctx,
    [
      `${EMOJI.profile} <b>Your Profile</b>`,
      "",
      `${EMOJI.tag} <b>Telegram ID:</b> <code>${user.telegramId}</code>`,
      user.username ? `${EMOJI.link} <b>@${escapeHtml(user.username)}</b>` : null,
      user.name ? `${EMOJI.write} <b>Name:</b> ${escapeHtml(user.name)}` : null,
      "",
      `${EMOJI.box} <b>Orders:</b> ${orderCount}`,
      `${EMOJI.star} <b>Favourites:</b> ${favCount}`,
      `${EMOJI.money} <b>Payments:</b> ${paymentCount}`,
      `${EMOJI.wallet} <b>Referral balance:</b> ${Number(user.balance).toFixed(2)} ETB`,
      `${EMOJI.people} <b>Successful referrals:</b> ${referralCount}`,
      `${EMOJI.gift} <b>Reward:</b> ${REFERRAL_REWARD_ETB} ETB per successful invite`,
      "",
      `${EMOJI.link} <b>Your referral link:</b>\n<code>${escapeHtml(referralLink)}</code>`,
      "",
      `<b>Recent referrals${referralCount > referrals.length ? ` (latest ${referrals.length} of ${referralCount})` : ""}:</b>`,
      ...(referralLines.length ? referralLines : ["No referrals yet. Share your link to invite friends."]),
      "",
      `${EMOJI.calendarAlt} <b>Joined:</b> ${user.createdAt.toLocaleDateString()}`,
    ]
      .filter(Boolean)
      .join("\n"),
    new InlineKeyboard()
      .url("Share referral link", shareUrl)
      .row()
      .text("Back", "nav:back")
      .text("Cancel", "nav:cancel")
      .text("Home", "nav:home"),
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
