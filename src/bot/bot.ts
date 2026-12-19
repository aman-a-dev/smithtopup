import "server-only";
import { Bot, session } from "grammy";
import type { BotContext, BotSessionData } from "./context";
import { PrismaSessionStorage } from "./session";
import { resolveBotUser } from "./handlers/middleware";
import { registerCommands } from "./handlers/commands";
import { registerNav } from "./handlers/nav";
import { registerHelpAndReferrals } from "./handlers/help-referrals";
import { registerProducts } from "./handlers/products";
import { registerBuy } from "./handlers/buy";
import { registerOrders } from "./handlers/orders";
import { registerPayments } from "./handlers/payments";
import { registerFavourites } from "./handlers/favourites";
import { registerFallback } from "./handlers/fallback";

function buildBot(): Bot<BotContext> {
  const token = process.env.BOT_TOKEN;
  if (!token) throw new Error("BOT_TOKEN not configured");

  const bot = new Bot<BotContext>(token);

  bot.use(
    session<BotSessionData, BotContext>({
      initial: () => ({}),
      storage: new PrismaSessionStorage(),
      getSessionKey: (ctx) => (ctx.chat ? String(ctx.chat.id) : undefined),
    }),
  );

  bot.use(resolveBotUser);   // ← once only

  // Registration order matters:
  //   1. Commands (/start, /menu, /cancel, /support, /profile)
  //   2. Reply-keyboard `hears` + main-menu inline callbacks + nav:*
  //   3. Feature-specific callbacks (bc:, cat:, prod:, buy:confirm, order:view, fav:remove)
  //   4. Flow text dispatcher (receipt/player-id)
  //   5. Fallback (answers any unmatched callback, replies to unmatched text)
  registerCommands(bot);
  registerNav(bot);
  registerHelpAndReferrals(bot);
  registerProducts(bot);
  registerBuy(bot);
  registerOrders(bot);
  registerPayments(bot);
  registerFavourites(bot);
  registerFallback(bot);     // ← MUST be last

  bot.catch((err) => {
    console.error("[bot] uncaught:", err);
  });

  return bot;
}

const globalForBot = global as unknown as { __grammyBot?: Bot<BotContext> };

let botInstance: Bot<BotContext> | null = null;
try {
  botInstance = globalForBot.__grammyBot ?? buildBot();
  if (process.env.NODE_ENV !== "production") globalForBot.__grammyBot = botInstance;
} catch (err) {
  console.error("[bot] failed to initialise:", err);
  botInstance = null;
}

export const bot = botInstance;
