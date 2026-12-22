import { InlineKeyboard } from "grammy";
import type { BotContext } from "../context";

type MediaOption =
  | { type: "photo"; url: string }
  | { type: "animation"; url: string };

/**
 * Edits the current callback message when possible, otherwise sends a new
 * one. Handles every transition:
 *
 *   text  → text        editMessageText
 *   text  → media       editMessageMedia (works on the current API)
 *   media → media       editMessageMedia (swaps the asset, keeps the bubble)
 *   media → text        deleteMessage + reply (Telegram can't strip media)
 *
 * Silently ignores Telegram's "message is not modified" response so a
 * repeated click doesn't produce a duplicate message.
 */
export async function safeEditOrSend(
  ctx: BotContext,
  text: string,
  keyboard: InlineKeyboard,
  media?: MediaOption,
) {
  if (ctx.callbackQuery) {
    try {
      if (media) {
        const msg = ctx.callbackQuery.message;
        const hasMedia = Boolean(
          msg &&
          (("photo" in msg && msg.photo) || ("animation" in msg && msg.animation)),
        );

        if (hasMedia) {
          await ctx.editMessageMedia(
            {
              type: media.type,
              media: media.url,
              caption: text,
              parse_mode: "HTML",
            },
            { reply_markup: keyboard },
          );
        } else {
          try { await ctx.deleteMessage(); } catch { /* ignore */ }
          if (media.type === "photo") {
            await ctx.replyWithPhoto(media.url, {
              caption: text,
              parse_mode: "HTML",
              reply_markup: keyboard,
            });
          } else {
            await ctx.replyWithAnimation(media.url, {
              caption: text,
              parse_mode: "HTML",
              reply_markup: keyboard,
            });
          }
        }
        return;
      }
      await ctx.editMessageText(text, {
        parse_mode: "HTML",
        reply_markup: keyboard,
      });
      return;
    } catch (err) {
      // Skip — the edit succeeded but Telegram considers it a no-op.
      if (
        err instanceof Error &&
        err.message.toLowerCase().includes("message is not modified")
      ) {
        return;
      }

      // Fallback: delete + send new message.
      try {
        await ctx.deleteMessage();
      } catch {
        /* ignore */
      }
    }
  }

  if (media?.type === "photo") {
    try {
      await ctx.replyWithPhoto(media.url, {
        caption: text,
        parse_mode: "HTML",
        reply_markup: keyboard,
      });
      return;
    } catch {
      /* fall through */
    }
  } else if (media?.type === "animation") {
    try {
      await ctx.replyWithAnimation(media.url, {
        caption: text,
        parse_mode: "HTML",
        reply_markup: keyboard,
      });
      return;
    } catch {
      /* fall through */
    }
  }

  await ctx.reply(text, { parse_mode: "HTML", reply_markup: keyboard });
}
