import type { Bot } from "grammy";
import { replyMainMenu } from "../keyboards";
import type { BotContext } from "../context";
import { resetFlow } from "../session";
import { showHome, showSupport, showProfile } from "./commands";
import {
  showProducts,
  showBigCategory,
  showCategoryProducts,
} from "./products";
import { showOrders } from "./orders";
import { showPayments } from "./payments";
import { showFavourites } from "./favourites";

async function handleBack(ctx: BotContext) {
  const flow = ctx.session.flow;
  if (!flow) {
    await showHome(ctx);
    return;
  }

  switch (flow.step) {
    case "browsing-big-categories":
      // Root of the products flow → back to main menu
      await showHome(ctx);
      return;

    case "browsing-categories":
      // Back to the list of big categories
      await showProducts(ctx);
      return;

    case "browsing-products":
      // Back to the categories inside the current big category
      if (flow.bigCategoryId) {
        await showBigCategory(ctx, flow.bigCategoryId);
      } else {
        await showProducts(ctx);
      }
      return;

    case "enter-player-id":
      // Back to the product list of the category
      if (flow.categoryId) {
        await showCategoryProducts(
          ctx,
          flow.categoryId,
          flow.productPage ?? 1,
        );
      } else if (flow.bigCategoryId) {
        await showBigCategory(ctx, flow.bigCategoryId);
      } else {
        await showProducts(ctx);
      }
      return;

    case "confirm-player":
      // Back to entering the player details
      ctx.session.flow = {
        ...flow,
        step: "enter-player-id",
        verifiedPlayer: undefined,
        currentFieldIndex: 0,
        requirements: {},
      };
      if (flow.productId) {
        const { startBuyFlow } = await import("./buy");
        await startBuyFlow(ctx, flow.productId, {
          productPage: flow.productPage,
        });
      }
      return;

    default:
      await showHome(ctx);
  }
}

async function handleNavHome(ctx: BotContext) {
  resetFlow(ctx);
  await showHome(ctx);
}

async function handleNavCancel(ctx: BotContext) {
  resetFlow(ctx);
  await ctx.reply("❌ Canceled. Back to the main menu.", {
    reply_markup: replyMainMenu,
  });
}

export function registerNav(bot: Bot<BotContext>) {
  bot.hears("🛍 Products", (ctx) => showProducts(ctx));
  bot.hears("📦 Orders", (ctx) => showOrders(ctx));
  bot.hears("⭐ Favourites", (ctx) => showFavourites(ctx));
  bot.hears("💳 Payments", (ctx) => showPayments(ctx));
  bot.hears("👤 Profile", (ctx) => showProfile(ctx));
  bot.hears("💬 Support", (ctx) => showSupport(ctx));

  bot.callbackQuery("menu:products", async (ctx) => {
    await ctx.answerCallbackQuery();
    await showProducts(ctx);
  });
  bot.callbackQuery("menu:orders", async (ctx) => {
    await ctx.answerCallbackQuery();
    await showOrders(ctx);
  });
  bot.callbackQuery("menu:payments", async (ctx) => {
    await ctx.answerCallbackQuery();
    await showPayments(ctx);
  });
  bot.callbackQuery("menu:favourites", async (ctx) => {
    await ctx.answerCallbackQuery();
    await showFavourites(ctx);
  });
  bot.callbackQuery("menu:profile", async (ctx) => {
    await ctx.answerCallbackQuery();
    await showProfile(ctx);
  });
  bot.callbackQuery("menu:support", async (ctx) => {
    await ctx.answerCallbackQuery();
    await showSupport(ctx);
  });
  bot.callbackQuery("menu:home", async (ctx) => {
    await ctx.answerCallbackQuery();
    await showHome(ctx);
  });

  bot.callbackQuery("nav:back", async (ctx) => {
    await ctx.answerCallbackQuery();
    await handleBack(ctx);
  });
  bot.callbackQuery("nav:home", async (ctx) => {
    await ctx.answerCallbackQuery();
    await handleNavHome(ctx);
  });
  bot.callbackQuery("nav:cancel", async (ctx) => {
    await ctx.answerCallbackQuery();
    await handleNavCancel(ctx);
  });
  bot.callbackQuery("noop", async (ctx) => {
    await ctx.answerCallbackQuery();
  });

  bot.on("callback_query:data", async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => null);
  });

  bot.on("message", async (ctx) => {
    await ctx.reply(
      "🤖 I didn't understand that. Use the buttons or /menu to continue.",
      { reply_markup: replyMainMenu },
    );
  });
}