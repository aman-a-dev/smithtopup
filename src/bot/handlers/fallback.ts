import type { Bot } from "grammy";
import { replyMainMenu } from "../keyboards";
import type { BotContext } from "../context";

/**
 * MUST be registered LAST in bot.ts — after every other handler.
 * Any middleware that matches `callback_query:data` or `message` before
 * this will intercept callbacks / text and prevent them from reaching
 * the specific handlers (that was the "Browse Free Fire" bug).
 */
export function registerFallback(bot: Bot<BotContext>) {
  bot.on("callback_query:data", async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => null);
  });

  bot.on("message", async (ctx) => {
    await ctx.reply(
      "<tg-emoji emoji-id='5883964934773019933'>❌</tg-emoji> <b> I didn't understand that. Use the buttons or /menu to continue.</b> <tg-emoji emoji-id='5884346886214653712' >✔️</tg-emoji>",
      { parse_mode: "HTML", reply_markup: replyMainMenu },
    );
  });
}