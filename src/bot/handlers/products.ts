import type { Bot } from "grammy";
import prisma from "@/lib/prisma";
import { formatPrice } from "@/lib/utils";
import type { BotContext } from "../context";
import {
  categoriesKeyboard,
  productsKeyboard,
  navRow,
} from "../keyboards";
import { resetFlow, setFlow } from "../session";

const PER_PAGE = 7;

export async function showProducts(
  ctx: BotContext,
  opts: { categoryId?: string; page?: number } = {},
): Promise<void> {
  if (opts.categoryId) return showCategoryProducts(ctx, opts.categoryId, opts.page ?? 1);

  resetFlow(ctx);
  setFlow(ctx, { step: "browsing-categories" });

  const bigCategories = await prisma.bigCategory.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
    include: {
      categories: {
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
        select: { id: true, name: true },
      },
    },
  });

  if (!bigCategories.length) {
    await ctx.reply("🛍 No products available right now. Check back soon.", {
      reply_markup: navRow(),
    });
    return;
  }

  const kb = categoriesKeyboard(
    bigCategories.flatMap((bc) => bc.categories),
  );

  await ctx.reply(
    [
      "🛍 <b>Shop all products</b>",
      "",
      "📂 Select a digital product category:",
    ].join("\n"),
    { parse_mode: "HTML", reply_markup: kb },
  );
}

export async function showCategoryProducts(
  ctx: BotContext,
  categoryId: string,
  page: number,
): Promise<void> {
  const category = await prisma.category.findFirst({
    where: { id: categoryId, isActive: true },
    include: {
      products: {
        where: { isActive: true, inStock: true },
        orderBy: { sortOrder: "asc" },
      },
    },
  });

  if (!category) {
    await ctx.reply("⚠️ Category not found or unavailable.");
    return showProducts(ctx);
  }

  const all = category.products;
  const totalPages = Math.max(1, Math.ceil(all.length / PER_PAGE));
  const current = Math.min(Math.max(1, page), totalPages);
  const slice = all.slice((current - 1) * PER_PAGE, current * PER_PAGE);

  setFlow(ctx, {
    step: "browsing-category",
    categoryId,
    categoryName: category.name,
    productPage: current,
  });

  if (!all.length) {
    await ctx.reply(
      `📦 <b>${category.name}</b>\n\nNo products available right now.`,
      { parse_mode: "HTML", reply_markup: navRow() },
    );
    return;
  }

  const kb = productsKeyboard(
    slice.map((p) => ({
      id: p.id,
      name: p.name,
      priceEtb: Number(p.sellPriceEtb),
    })),
    categoryId,
    current,
    totalPages,
  );

  await ctx.reply(
    [
      `📦 <b>${category.name}</b>`,
      "",
      `Page ${current} of ${totalPages} · ${all.length} products`,
      "",
      "Tap a product to buy it:",
    ].join("\n"),
    { parse_mode: "HTML", reply_markup: kb },
  );
}

async function handleCategoryPage(ctx: BotContext, categoryId: string, page: number) {
  await showCategoryProducts(ctx, categoryId, page);
}

async function handleProductSelect(ctx: BotContext, productId: string) {
  const { startBuyFlow } = await import("./buy");
  await startBuyFlow(ctx, productId);
}

export function registerProducts(bot: Bot<BotContext>) {
  bot.callbackQuery(/^cat:(?!page:)(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const categoryId = ctx.match[1];
    await showCategoryProducts(ctx, categoryId, 1);
  });

  bot.callbackQuery(/^cat:page:([^:]+):(\d+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await handleCategoryPage(ctx, ctx.match[1], Number(ctx.match[2]));
  });

  bot.callbackQuery(/^prod:(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await handleProductSelect(ctx, ctx.match[1]);
  });

  // /products alias
  bot.command("products", (ctx) => showProducts(ctx));
}