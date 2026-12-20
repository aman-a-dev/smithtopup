import { InlineKeyboard, type Bot } from "grammy";
import prisma from "@/lib/prisma";
import { REFERRAL_REWARD_ETB, SUPPORTLINK } from "@/lib/constants";
import { getReferralBotUsername } from "@/lib/referrals";
import type { BotContext } from "../context";
import { resetFlow } from "../session";
import { safeEditOrSend } from "../helpers/render";
import { EMOJI, EMOJI_ID } from "../emoji";
import { navRow } from "../keyboards";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]!);
}

export async function showHowToUse(ctx: BotContext) {
  resetFlow(ctx);
  const lines = [
    `${EMOJI.info} <b>How to use Smith Top Up</b>`,
    "",
    `<b>Telegram bot</b>`,
    "1. Tap <b>Products</b>, choose a category and product, then enter the required player/account details.",
    "2. Confirm the displayed player/product details and accept the payment terms.",
    "3. Pay using one of the supported methods and submit the receipt message or link when asked.",
    "4. Track progress in <b>Orders</b>; payment records are under <b>Payments</b>.",
    "5. Use <b>Profile</b> for your account details, <b>Referrals</b> for your invite link/rewards, and <b>Support</b> if you need help.",
    "",
    `<b>Telegram Mini App</b>`,
    "If the bot has an <b>Open App</b> or menu button, tap it to open the Mini App. Browse the catalog there, select a product, enter the requested player details, review the order, and follow the payment instructions shown at checkout. You can return to the bot to check order status or get support.",

    "",
    "━━━━━━━━━━━━━━━━━━",
    "",

    `${EMOJI.info} <b>Smith Top Up እንዴት መጠቀም ይቻላል?</b>`,
    "",
    `<b>Telegram Bot</b>`,
    "1. <b>Products</b> የሚለውን ይጫኑ፣ የምርት ምድብና ምርት ይምረጡ፣ ከዚያ የተጫዋችዎን ወይም የአካውንትዎን መረጃ ያስገቡ።",
    "2. የታየውን የተጫዋችና የምርት መረጃ ያረጋግጡ እና የክፍያ ደንቦችን ይቀበሉ።",
    "3. ከሚደገፉት የክፍያ ዘዴዎች በአንዱ ይክፈሉ። ሲጠየቁም የክፍያ ደረሰኙን ወይም ሊንኩን ይላኩ።",
    "4. የትዕዛዝዎን ሂደት <b>Orders</b> ውስጥ ይከታተሉ። የክፍያ መረጃዎችን ደግሞ <b>Payments</b> ውስጥ ያገኛሉ።",
    "5. የአካውንትዎን መረጃ ለማየት <b>Profile</b>፣ የግብዣ ሊንክዎንና ሽልማቶችን ለማግኘት <b>Referrals</b>፣ እገዛ ከፈለጉ ደግሞ <b>Support</b> ይጠቀሙ።",
    "",
    `<b>Telegram Mini App</b>`,
    "ቦቱ ውስጥ <b>Open App</b> ወይም Menu የሚል ቁልፍ ካለ ይጫኑት። Mini App ውስጥ የሚፈልጉትን ምርት ይምረጡ፣ የተጫዋችዎን መረጃ ያስገቡ፣ ትዕዛዝዎን ያረጋግጡ እና በክፍያ ጊዜ የሚታዩትን መመሪያዎች ይከተሉ። የትዕዛዝዎን ሁኔታ ለማየት ወይም እገዛ ለማግኘት ወደ ቦቱ መመለስ ይችላሉ።",
    "",
    `${EMOJI.shield} Questions? Contact ${SUPPORTLINK}`,
    `<i>ጥያቄ አለዎት? እገዛ ለማግኘት ${SUPPORTLINK} ያግኙን።</i>`,
  ];
  await safeEditOrSend(
    ctx,
    lines.join("\n"),
    new InlineKeyboard()
      .text("Products", "menu:products").icon(EMOJI_ID.products)
      .text("Orders", "menu:orders").icon(EMOJI_ID.orders).row()
      .text("Back", "nav:back").icon(EMOJI_ID.back)
      .text("Home", "nav:home").icon(EMOJI_ID.home),
  );
}

export async function showReferrals(ctx: BotContext) {
  resetFlow(ctx);
  const user = ctx.state.user;
  if (!user) {
    await safeEditOrSend(ctx, `${EMOJI.warning} <b>Couldn't load your referral information. Try /start again.</b>`, navRow());
    return;
  }

  const [referrals, count] = await Promise.all([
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
      `${EMOJI.people} <b>Referral program</b>`,
      "",
      `${EMOJI.wallet} <b>Reward balance:</b> ${Number(user.balance).toFixed(2)} ETB`,
      `${EMOJI.people} <b>Invited users:</b> ${count}`,
      `${EMOJI.gift} <b>Reward:</b> ${REFERRAL_REWARD_ETB} ETB for each eligible new registration`,
      "",
      `${EMOJI.link} <b>Your referral link:</b>\n<code>${escapeHtml(referralLink)}</code>`,
      "",
      `<b>Recent referrals${count > referrals.length ? ` (latest ${referrals.length} of ${count})` : ""}:</b>`,
      ...(referralLines.length ? referralLines : ["No referrals yet. Share your link to invite friends."]),
    ].join("\n"),
    new InlineKeyboard()
      .url("Share referral link", shareUrl).icon(EMOJI_ID.referrals).row()
      .text("Back", "nav:back").icon(EMOJI_ID.back)
      .text("Home", "nav:home").icon(EMOJI_ID.home),
  );
}

export function registerHelpAndReferrals(bot: Bot<BotContext>) {
  bot.command("help", showHowToUse);
  bot.command("howto", showHowToUse);
  bot.command("referrals", showReferrals);
  bot.hears("How to use", showHowToUse);
  bot.hears("Referrals", showReferrals);

  bot.callbackQuery("menu:howto", async (ctx) => {
    await ctx.answerCallbackQuery();
    await showHowToUse(ctx);
  });
  bot.callbackQuery("menu:referrals", async (ctx) => {
    await ctx.answerCallbackQuery();
    await showReferrals(ctx);
  });
}
