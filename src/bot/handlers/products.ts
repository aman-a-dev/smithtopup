import type { Bot } from "grammy";
import { InlineKeyboard } from "grammy";
import prisma from "@/lib/prisma";
import type { BotContext } from "../context";
import { addCatalogButton, productsKeyboard, navRow } from "../keyboards";
import { resetFlow, setFlow } from "../session";
import { safeEditOrSend } from "../helpers/render";
import { publicUrl } from "../assets";
import { EMOJI, EMOJI_ID } from "../emoji";

const PER_PAGE = 7;

export async function showProducts(
  ctx: BotContext,
  opts: { bigCategoryId?: string; categoryId?: string; page?: number } = {},
): Promise<void> {
  if (opts.categoryId)
    return showCategoryProducts(ctx, opts.categoryId, opts.page ?? 1);
  if (opts.bigCategoryId) return showBigCategory(ctx, opts.bigCategoryId);

  resetFlow(ctx);
  setFlow(ctx, { step: "browsing-big-categories" });

  const bigCategories = await prisma.bigCategory.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      _count: { select: { categories: { where: { isActive: true } } } },
      categories: {
        where: { isActive: true },
        select: {
          _count: {
            select: { products: { where: { isActive: true, inStock: true } } },
          },
        },
      },
    },
  });

  if (!bigCategories.length) {
    await safeEditOrSend(
      ctx,
      `${EMOJI.shoppingBag} <b>Shop all products</b>\n\n${EMOJI.info} <b>No categories available right now.</b>`,
      navRow(),
    );
    return;
  }

  const totalProducts = bigCategories.reduce(
    (sum, bc) => sum + bc.categories.reduce((s, c) => s + c._count.products, 0),
    0,
  );

  const lines = [
    `${EMOJI.shoppingBag} <b>Shop all products</b>`,
    "",
    `${EMOJI.folder} <b>Choose a big category:</b>`,
    "",
    ...bigCategories.map((bc) => {
      const count = bc.categories.reduce((s, c) => s + c._count.products, 0);
      const iconEmoji = bc.emojiId ? `<tg-emoji emoji-id=${bc.emojiId}>${bc.icon}</tg-emoji>` : bc.icon
      return `${iconEmoji} <b>${bc.name}</b> — ${count} products`;
    }),
    "",
    `${EMOJI.sparkles} <b>${bigCategories.length} categories · ${totalProducts} products total</b>`,
  ];

  const kb = new InlineKeyboard();
  for (const bc of bigCategories) {
    const count = bc.categories.reduce((s, c) => s + c._count.products, 0);
    addCatalogButton(
      kb,
      `${bc.name} (${count})`,
      `bc:${bc.id}`,
      bc.emojiId,
      bc.icon,
    ).row();
  }
  kb.text("Manual products", "menu:manual").icon(EMOJI_ID.products).row();
  kb.text("Home", "nav:home").icon(EMOJI_ID.home);

  const heroUrl = publicUrl("hero.png");
  await safeEditOrSend(
    ctx,
    lines.join("\n"),
    kb,
    heroUrl ? { type: "photo", url: heroUrl } : undefined,
  );
}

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
            select: { products: { where: { isActive: true, inStock: true } } },
          },
        },
      },
    },
  });

  if (!bc) {
    await safeEditOrSend(
      ctx,
      `${EMOJI.warning} <b>Big category not found or unavailable.</b>`,
      navRow(),
    );
    return showProducts(ctx);
  }

  setFlow(ctx, {
    step: "browsing-categories",
    bigCategoryId: bc.id,
    bigCategoryName: bc.name,
  });

  if (!bc.categories.length) {
    await safeEditOrSend(
      ctx,
      `${EMOJI.box} <b>${bc.name}</b>\n\n${EMOJI.info} <b>No categories available right now.</b>`,
      navRow(),
    );
    return;
  }

  const kb = new InlineKeyboard();
  for (const cat of bc.categories) {
    addCatalogButton(
      kb,
      `${cat.name} (${cat._count.products})`,
      `cat:${cat.id}`,
      cat.emojiId,
      cat.icon,
    ).row();
  }
  kb.text("Back", "nav:back").icon(EMOJI_ID.back)
    .text("Cancel", "nav:cancel").icon(EMOJI_ID.cancel)
    .text("Home", "nav:home").icon(EMOJI_ID.home);

  const iconEmoji = bc.emojiId ? `<tg-emoji emoji-id=${bc.emojiId}>${bc.icon}</tg-emoji>` : bc.icon

  const lines = [
    `${iconEmoji} <b>${bc.name}</b>`,
    bc.description ?? null,
    "",
    `${EMOJI.folder} <b>Choose a category:</b>`,
  ]
    .filter((x): x is string => x !== null && x !== undefined)
    .join("\n");

  const photoUrl = bc.imageUrl
    ? `https://shop2topup.com/api/public/img/${bc.imageUrl}?w=800&q=80`
    : null;

  await safeEditOrSend(
    ctx,
    lines,
    kb,
    photoUrl ? { type: "photo", url: photoUrl } : undefined,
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
      bigCategory: {
        select: { id: true, name: true, icon: true, imageUrl: true },
      },
      products: {
        where: { isActive: true, inStock: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      },
    },
  });

  if (!category) {
    await safeEditOrSend(
      ctx,
      `${EMOJI.warning} <b>Category not found or unavailable.</b>`,
      navRow(),
    );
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
    await safeEditOrSend(
      ctx,
      `${EMOJI.box} <b>${category.name}</b>\n\n${EMOJI.info} <b>No products available right now.</b>`,
      navRow(),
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

  const iconEmoji = category.emojiId ? `<tg-emoji emoji-id=${category.emojiId}>${category.icon}</tg-emoji>` : category.icon

  const lines = [
    `${iconEmoji} <b>${category.name}</b>`,
    `${EMOJI.folder} <i>${category.bigCategory.name}</i>`,
    "",
    `${EMOJI.sparkles} <b>Page ${current}/${totalPages} · ${all.length} products</b>`,
    "",
    `${EMOJI.sparkles} <b>Tap a product to buy it:</b>`,
  ].join("\n");

  const photoUrl = category.imageUrl
    ? `https://shop2topup.com/api/public/img/${category.imageUrl}?w=800&q=80`
    : category.bigCategory.imageUrl
      ? `https://shop2topup.com/api/public/img/${category.bigCategory.imageUrl}?w=800&q=80`
      : null;

  await safeEditOrSend(
    ctx,
    lines,
    kb,
    photoUrl ? { type: "photo", url: photoUrl } : undefined,
  );
}

async function handleProductSelect(ctx: BotContext, productId: string) {
  const productPage = ctx.session.flow?.productPage ?? 1;
  const { startBuyFlow } = await import("./buy");
  await startBuyFlow(ctx, productId, { productPage });
}

export function registerProducts(bot: Bot<BotContext>) {
  bot.callbackQuery(/^bc:(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await showBigCategory(ctx, ctx.match[1]);
  });

  bot.callbackQuery(/^cat:(?!page:)(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await showCategoryProducts(ctx, ctx.match[1], 1);
  });

  bot.callbackQuery(/^cat:page:([^:]+):(\d+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await showCategoryProducts(ctx, ctx.match[1], Number(ctx.match[2]));
  });

  bot.callbackQuery(/^prod:(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await handleProductSelect(ctx, ctx.match[1]);
  });

  bot.command("products", (ctx) => showProducts(ctx));
}
