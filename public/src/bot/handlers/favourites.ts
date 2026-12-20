import type { Bot } from "grammy";
import { InlineKeyboard } from "grammy";
import prisma from "@/lib/prisma";
import { formatPrice } from "@/lib/utils";
import type { BotContext } from "../context";
import { navRow } from "../keyboards";
import { resetFlow } from "../session";
import { safeEditOrSend } from "../helpers/render";
import { EMOJI, EMOJI_ID } from "../emoji";

export async function showFavourites(ctx: BotContext) {
  resetFlow(ctx);
  const user = ctx.state.user;
  if (!user) return;

  const favs = await prisma.favourite.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    include: {
      product: { include: { category: { include: { bigCategory: true } } } },
    },
  });

  if (!favs.length) {
    await safeEditOrSend(
      ctx,
      `${EMOJI.star} <b>You haven't favourited any products yet.</b>`,
      navRow(),
    );
    return;
  }

  const lines = [`${EMOJI.star} <b>Your favourites</b>`, ""];
  const kb = new InlineKeyboard();
  for (const f of favs) {
    lines.push(
      `${EMOJI.fireHeart} <b>${f.product.name}</b> — ${formatPrice(Number(f.product.sellPriceEtb))} <i>(${f.product.category.name})</i>`,
    );
    kb.text(
      `Remove ${f.product.name.slice(0, 20)}`,
      `fav:remove:${f.productId}`,
    )
      .icon(EMOJI_ID.cancel)
      .row();
  }
  kb.text("Home", "nav:home").icon(EMOJI_ID.home);

  await safeEditOrSend(ctx, lines.join("\n"), kb);
}

export function registerFavourites(bot: Bot<BotContext>) {
  bot.command("favourites", showFavourites);

  bot.callbackQuery(/^fav:remove:(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => null);
    const user = ctx.state.user;
    if (!user) return;
    const productId = ctx.match[1];
    await prisma.favourite
      .delete({ where: { userId_productId: { userId: user.id, productId } } })
      .catch(() => null);
    await showFavourites(ctx);
  });
}