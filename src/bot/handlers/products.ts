import type { Bot } from "grammy";
import { InlineKeyboard } from "grammy";
import prisma from "@/lib/prisma";
import type { BotContext } from "../context";
import { productsKeyboard, navRow } from "../keyboards";
import { resetFlow, setFlow } from "../session";

const PER_PAGE = 7;

// ─────────────────────────────────────────────
// Level 1 — BigCategories
// ─────────────────────────────────────────────

export async function showProducts(
  ctx: BotContext,
  opts: { bigCategoryId?: string; categoryId?: string; page?: number } = {},
): Promise<void> {
  if (opts.categoryId) {
    return showCategoryProducts(ctx, opts.categoryId, opts.page ?? 1);
  }
  if (opts.bigCategoryId) {
    return showBigCategory(ctx, opts.bigCategoryId);
  }

  resetFlow(ctx);
  setFlow(ctx, { step: "browsing-big-categories" });

  const bigCategories = await prisma.bigCategory.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      _count: {
        select: { categories: { where: { isActive: true } } },
      },
      categories: {
        where: { isActive: true },
        select: {
          _count: {
            select: {
              products: { where: { isActive: true, inStock: true } },
            },
          },
        },
      },
    },
  });

  if (!bigCategories.length) {
    await ctx.reply(
      "🛍 <b>Shop all products</b>\n\nNo categories available right now. Check back soon.",
      { parse_mode: "HTML", reply_markup: navRow() },
    );
    return;
  }

  await ctx.reply("🛍 <b>Shop all products</b>\n\n📂 Choose a big category:", {
    parse_mode: "HTML",
  });

  for (const bc of bigCategories) {
    const productCount = bc.categories.reduce(
      (sum, c) => sum + c._count.products,
      0,
    );

    const caption = [
      `<b>${bc.icon ?? "📦"} ${bc.name}</b>`,
      bc.description ?? null,
      `${bc._count.categories} categories · ${productCount} products`,
    ]
      .filter((x): x is string => x !== null && x !== undefined)
      .join("\n");

    const kb = new InlineKeyboard().text(
      `🛍 Browse ${bc.name}`,
      `bc:${bc.id}`,
    );

    if (bc.imageUrl) {
      try {
        await ctx.replyWithPhoto(
          `https://shop2topup.com/api/public/img/${bc.imageUrl}?w=800&q=80`,
          { caption, parse_mode: "HTML", reply_markup: kb },
        );
        continue;
      } catch {
        /* fall through to text */
      }
    }

    await ctx.reply(caption, {
      parse_mode: "HTML",
      reply_markup: kb,
    });
  }
}

// ─────────────────────────────────────────────
// Level 2 — Categories in a BigCategory
// ─────────────────────────────────────────────

export async function showBigCategory(
  ctx: BotContext,
  bigCategoryId: string,
): Promise<void> {
  const bc = await prisma.bigCategory.findFirst({
    where: { id: bigCategoryId, isActive: true },
    include: {
      categories: {
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        include: {
          _count: {
            select: {
              products: { where: { isActive: true, inStock: true } },
            },
          },
        },
      },
    },
  });

  if (!bc) {
    await ctx.reply("⚠️ Big category not found or unavailable.");
    return showProducts(ctx);
  }

  setFlow(ctx, {
    step: "browsing-categories",
    bigCategoryId: bc.id,
    bigCategoryName: bc.name,
  });

  if (!bc.categories.length) {
    await ctx.reply(
      `<b>${bc.icon ?? "📦"} ${bc.name}</b>\n\nNo categories available right now.`,
      { parse_mode: "HTML", reply_markup: navRow() },
    );
    return;
  }

  const kb = new InlineKeyboard();
  for (const cat of bc.categories) {
    const icon = cat.icon ?? "🎮";
    kb.text(
      `${icon} ${cat.name} (${cat._count.products})`,
      `cat:${cat.id}`,
    ).row();
  }
  kb.text("◀ Back", "nav:back")
    .text("✖ Cancel", "nav:cancel")
    .text("🏠 Home", "nav:home");

  const lines = [
    `<b>${bc.icon ?? "📦"} ${bc.name}</b>`,
    bc.description ?? null,
    "",
    "📂 Choose a category:",
  ]
    .filter((x): x is string => x !== null && x !== undefined)
    .join("\n");

  await ctx.reply(lines, {
    parse_mode: "HTML",
    reply_markup: kb,
  });
}

// ─────────────────────────────────────────────
// Level 3 — Products in a Category (paginated)
// ─────────────────────────────────────────────

export async function showCategoryProducts(
  ctx: BotContext,
  categoryId: string,
  page: number,
): Promise<void> {
  const category = await prisma.category.findFirst({
    where: { id: categoryId, isActive: true },
    include: {
      bigCategory: { select: { id: true, name: true, icon: true } },
      products: {
        where: { isActive: true, inStock: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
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
    step: "browsing-products",
    bigCategoryId: category.bigCategory.id,
    bigCategoryName: category.bigCategory.name,
    categoryId,
    categoryName: category.name,
    productPage: current,
  });

  if (!all.length) {
    await ctx.reply(
      `<b>${category.icon ?? "🎮"} ${category.name}</b>\n\nNo products available right now.`,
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

  const lines = [
    `<b>${category.icon ?? "🎮"} ${category.name}</b>`,
    `<i>${category.bigCategory.icon ?? "📦"} ${category.bigCategory.name}</i>`,
    "",
    `Page ${current}/${totalPages} · ${all.length} products`,
    "",
    "Tap a product to buy it:",
  ].join("\n");

  await ctx.reply(lines, {
    parse_mode: "HTML",
    reply_markup: kb,
  });
}

// ─────────────────────────────────────────────
// Registration
// ─────────────────────────────────────────────

async function handleProductSelect(ctx: BotContext, productId: string) {
  const productPage = ctx.session.flow?.productPage ?? 1;
  const { startBuyFlow } = await import("./buy");
  await startBuyFlow(ctx, productId, { productPage });
}

export function registerProducts(bot: Bot<BotContext>) {
  // BigCategory → Categories  (level 1 → 2)
  bot.callbackQuery(/^bc:(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await showBigCategory(ctx, ctx.match[1]);
  });

  // Category → Products page 1  (level 2 → 3)
  bot.callbackQuery(/^cat:(?!page:)(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await showCategoryProducts(ctx, ctx.match[1], 1);
  });

  // Category pagination
  bot.callbackQuery(/^cat:page:([^:]+):(\d+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await showCategoryProducts(ctx, ctx.match[1], Number(ctx.match[2]));
  });

  // Product → Buy flow
  bot.callbackQuery(/^prod:(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await handleProductSelect(ctx, ctx.match[1]);
  });

  bot.command("products", (ctx) => showProducts(ctx));
}