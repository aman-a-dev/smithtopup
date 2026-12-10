import type { MiddlewareFn } from "grammy";
import prisma from "@/lib/prisma";
import type { BotContext } from "../context";

/** Resolves (or creates) the DB user for ctx.from. Caches on ctx.state.user. */
export const resolveBotUser: MiddlewareFn<BotContext> = async (ctx, next) => {
  const from = ctx.from;
  if (!from) return next();

  const telegramId = String(from.id);
  const name =
    [from.first_name, from.last_name].filter(Boolean).join(" ").trim() ||
    from.username ||
    `TG-${from.id}`;
  const avatar = null;
  const username = from.username ?? null;

  const user = await prisma.user.upsert({
    where: { telegramId },
    update: { name, username, avatar },
    create: { telegramId, name, username, avatar },
  });

  // Defensive: grammY normally initialises ctx.state = {}, but if the
  // runtime bundler dropped the field initialiser we get `undefined` here.
  // `??=` reinitialises it only when missing, and is a no-op otherwise.
  const state = ((ctx as unknown as { state?: Record<string, unknown> })
    .state ??= {});
  state.user = user;

  // Persist userId on the session row for observability (best-effort).
  if (ctx.chat?.id) {
    await prisma.botSession
      .updateMany({
        where: { chatId: String(ctx.chat.id) },
        data: { userId: user.id },
      })
      .catch(() => null);
  }
  return next();
};