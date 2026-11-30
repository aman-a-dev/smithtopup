import "server-only";
import { Bot, session } from "grammy";
import type { BotContext } from "./context";
import { PrismaSessionStorage } from "./session";
import { resolveBotUser } from "./handlers/_middleware";
import { registerCommands } from "./handlers/commands";
import { registerNav } from "./handlers/nav";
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

  bot.use(resolveBotUser);

  // Register in this order — commands & reply-keyboard first, then callbacks,
  // then flow text handlers, then fallback.
  bot.use(resolveBotUser);

  registerCommands(bot);
  registerNav(bot);
  registerProducts(bot);
  registerBuy(bot);
  registerOrders(bot);
  registerPayments(bot);
  registerFavourites(bot);
  registerFallback(bot);   // ← MUST be last

  bot.catch((err) => {
    console.error("[bot] uncaught:", err);
  });

  return bot;
}

// type-only re-export for handlers
import type { BotSessionData } from "./context";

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


