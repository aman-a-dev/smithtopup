import type { Bot } from "grammy";
import { InlineKeyboard } from "grammy";
import prisma from "@/lib/prisma";
import { formatPrice } from "@/lib/utils";
import type { BotContext } from "../context";
import { navRow } from "../keyboards";
import { resetFlow } from "../session";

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
    await ctx.reply("⭐ You haven't favourited any products yet.", {
      reply_markup: navRow(),
    });
    return;
  }

  const lines = ["⭐ <b>Your favourites</b>", ""];
  const kb = new InlineKeyboard();
  for (const f of favs) {
    lines.push(
      `• ${f.product.name} — ${formatPrice(Number(f.product.sellPriceEtb))} (${f.product.category.name})`,
    );
    kb.text(`✖ ${f.product.name.slice(0, 20)}`, `fav:remove:${f.productId}`).row();
  }
  kb.text("🏠 Home", "nav:home");

  await ctx.reply(lines.join("\n"), {
    parse_mode: "HTML",
    reply_markup: kb,
  });
}

export function registerFavourites(bot: Bot<BotContext>) {
  bot.command("favourites", showFavourites);

  bot.callbackQuery(/^fav:remove:(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const user = ctx.state.user;
    if (!user) return;
    const productId = ctx.match[1];
    await prisma.favourite
      .delete({ where: { userId_productId: { userId: user.id, productId } } })
      .catch(() => null);
    await ctx.reply("✅ Removed from favourites.", { reply_markup: navRow() });
    await showFavourites(ctx);
  });
}