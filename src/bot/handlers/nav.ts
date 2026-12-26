import type { Bot } from "grammy";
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
import { safeEditOrSend } from "../helpers/render";
import { navRow } from "../keyboards";
import { EMOJI } from "../emoji";

async function handleBack(ctx: BotContext) {
  const flow = ctx.session.flow;
  if (!flow) {
    await showHome(ctx);
    return;
  }

  switch (flow.step) {
    case "browsing-big-categories":
      await showHome(ctx);
      return;
    case "browsing-categories":
      await showProducts(ctx);
      return;
    case "browsing-products":
      if (flow.bigCategoryId) {
        await showBigCategory(ctx, flow.bigCategoryId);
      } else {
        await showProducts(ctx);
      }
      return;
    case "browsing-manual-categories":
      await showHome(ctx);
      return;
    case "browsing-manual-products":
      // Back from any manual node returns to the root manual categories list.
      {
        const { showManualCategories } = await import("./manual");
        await showManualCategories(ctx);
      }
      return;
    case "choose-manual-quantity":
    case "enter-manual-credentials":
      if (flow.manualParentId) {
        const { showManualNode } = await import("./manual");
        await showManualNode(ctx, flow.manualParentId);
      } else {
        const { showManualCategories } = await import("./manual");
        await showManualCategories(ctx);
      }
      return;
    case "choose-quantity":
    case "enter-player-id":
      if (flow.categoryId) {
        await showCategoryProducts(ctx, flow.categoryId, flow.productPage ?? 1);
      } else if (flow.bigCategoryId) {
        await showBigCategory(ctx, flow.bigCategoryId);
      } else {
        await showProducts(ctx);
      }
      return;
    case "confirm-player":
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
          quantity: flow.quantity,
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
  await safeEditOrSend(
    ctx,
    `${EMOJI.cross} <b>Canceled. Back to the main menu.</b>`,
    navRow(),
  );
}

export function registerNav(bot: Bot<BotContext>) {
  bot.hears("Products", (ctx) => showProducts(ctx));
  bot.hears("Orders", (ctx) => showOrders(ctx));
  bot.hears("Favourites", (ctx) => showFavourites(ctx));
  bot.hears("Payments", (ctx) => showPayments(ctx));
  bot.hears("Profile", (ctx) => showProfile(ctx));
  bot.hears("Support", (ctx) => showSupport(ctx));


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
}
