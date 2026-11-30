import type { MiddlewareFn } from "grammy";
import prisma from "@/lib/prisma";
import type { BotContext } from "../context";

/** Resolves (or creates) the DB user for ctx.from. Caches on ctx.state.user. */
export const resolveBotUser: MiddlewareFn<BotContext> = async (ctx, next) => {
  const from = ctx.from;
  if (!from) return next();

  const telegramId = String(from.id);
  const name = [from.first_name, from.last_name].filter(Boolean).join(" ").trim() ||
    from.username ||
    `TG-${from.id}`;
  const avatar = null;
  const username = from.username ?? null;

  const user = await prisma.user.upsert({
    where: { telegramId },
    update: { name, username, avatar },
    create: { telegramId, name, username, avatar },
  });

  ctx.state.user = user;

  // Persist userId on the session row for observability
  await prisma.botSession
    .updateMany({ where: { chatId: String(ctx.chat?.id ?? "") }, data: { userId: user.id } })
    .catch(() => null);

  return next();
};