import type { Bot } from "grammy";
import prisma from "@/lib/prisma";
import {
  PAYMENTNAME,
  PAYMENTNUMBER,
  SUPPORTLINK,
  CHANNELLINK,
  GROUPLINK,
} from "@/lib/constants";
import { formatPrice } from "@/lib/utils";
import type { BotContext } from "../context";
import { replyMainMenu, inlineMainMenu, navRow } from "../keyboards";
import { resetFlow } from "../session";
import { sendAssetPhoto } from "../assets";

// ... everything above stays the same ...

const WELCOME_HTML = [
  "👋 <b>Welcome to Smith TOPUP</b> 🛍",
  "",
  "⚪️ <i>Gaming top-ups &amp; subscriptions</i>",
  "",
  "🏪 <b>Products</b> — Browse available products",
  "📦 <b>Orders</b> — View orders and order details",
  "⭐ <b>Favourites</b> — Your saved products",
  "💳 <b>Payments</b> — Your payment history",
  "👤 <b>Profile</b> — Account overview",
  "💬 <b>Support</b> — Contact customer assistance",
  "",
  `📢 Channel: ${CHANNELLINK}`,
  `👥 Group: ${GROUPLINK}`,
  `🆘 Support: ${SUPPORTLINK}`,
  "",
  "⚡ ፈጣን አውቶሜትድ አቅርቦት እና 100% ዋስትና ያለው አገልግሎት።",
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
  // Ensure reply keyboard is present
  await ctx.reply("Choose an option below 👇", {
    reply_markup: replyMainMenu,
  });
}

async function showHome(ctx: BotContext) {
  resetFlow(ctx);
  await ctx.reply("🏠 <b>Main Menu</b>", {
    parse_mode: "HTML",
    reply_markup: replyMainMenu,
  });
  await ctx.reply("What would you like to do?", {
    reply_markup: inlineMainMenu(),
  });
}

async function handleCancel(ctx: BotContext) {
  resetFlow(ctx);
  const hadFlow = Boolean(ctx.session.flow);
  await ctx.reply(
    hadFlow
      ? "❌ Canceled. Back to the main menu."
      : "🏠 Main menu.",
    { reply_markup: replyMainMenu },
  );
}

async function showSupport(ctx: BotContext) {
  resetFlow(ctx);
  await ctx.reply(
    [
      "💬 <b>Support</b>",
      "",
      "We're here to help with any question or issue.",
      "",
      `🆘 Direct support: ${SUPPORTLINK}`,
      `📢 Channel: ${CHANNELLINK}`,
      `👥 Group: ${GROUPLINK}`,
    ].join("\n"),
    {
      parse_mode: "HTML",
      reply_markup: navRow(),
      link_preview_options: { is_disabled: true },
    },
  );
}

async function showProfile(ctx: BotContext) {
  resetFlow(ctx);
  const user = ctx.state.user;
  if (!user) {
    await ctx.reply("⚠️ Couldn't load your profile. Try /start again.");
    return;
  }

  const [orderCount, favCount, paymentCount] = await Promise.all([
    prisma.order.count({ where: { userId: user.id } }),
    prisma.favourite.count({ where: { userId: user.id } }),
    prisma.payment.count({ where: { order: { userId: user.id } } }),
  ]);

  await ctx.reply(
    [
      "👤 <b>Your Profile</b>",
      "",
      `🆔 Telegram ID: <code>${user.telegramId}</code>`,
      user.username ? `🔗 @${user.username}` : null,
      user.name ? `📝 Name: ${user.name}` : null,
      "",
      `📦 Orders: ${orderCount}`,
      `⭐ Favourites: ${favCount}`,
      `💳 Payments: ${paymentCount}`,
      "",
      `📅 Joined: ${user.createdAt.toLocaleDateString()}`,
    ]
      .filter(Boolean)
      .join("\n"),
    { parse_mode: "HTML", reply_markup: navRow() },
  );
}

export function registerCommands(bot: Bot<BotContext>) {
  bot.command("start", showWelcome);
  bot.command("menu", showHome);
  bot.command("cancel", handleCancel);
  bot.command("support", showSupport);   // was handleSupport
  bot.command("profile", showProfile);   // was handleProfile
  bot.command("help", showWelcome);
}

export { showHome, showWelcome, showSupport, showProfile };