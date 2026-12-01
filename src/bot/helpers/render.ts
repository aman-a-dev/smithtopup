import { InlineKeyboard } from "grammy";
import type { BotContext } from "../context";

/**
 * Attempts to edit the current message if the update is a callback query.
 * Falls back to sending a new message if editing fails.
 */
export async function safeEditOrSend(
  ctx: BotContext,
  text: string,
  keyboard: InlineKeyboard,
  photoUrl?: string,
) {
  if (ctx.callbackQuery) {
    try {
      if (photoUrl) {
        await ctx.editMessageMedia(
          { type: "photo", media: photoUrl, caption: text, parse_mode: "HTML" },
          { reply_markup: keyboard }
        );
      } else {
        await ctx.editMessageText(text, {
          parse_mode: "HTML",
          reply_markup: keyboard,
        });
      }
      return;
    } catch (err) {
      // Ignore error, fall through to send new message
    }
  }

  if (photoUrl) {
    try {
      await ctx.replyWithPhoto(photoUrl, {
        caption: text,
        parse_mode: "HTML",
        reply_markup: keyboard,
      });
      return;
    } catch (err) {
      // Ignore error, fall through to text
    }
  }

  await ctx.reply(text, {
    parse_mode: "HTML",
    reply_markup: keyboard,
  });
}