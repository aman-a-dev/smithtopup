import type { StorageAdapter } from "grammy";
import prisma from "@/lib/prisma";
import type { BotContext, BotSessionData } from "./context";

export class PrismaSessionStorage implements StorageAdapter<BotSessionData> {
  async read(key: string): Promise<BotSessionData | undefined> {
    const row = await prisma.botSession.findUnique({ where: { chatId: key } });
    if (!row) return undefined;
    return (row.data ?? {}) as BotSessionData;
  }

  async write(key: string, value: BotSessionData): Promise<void> {
    await prisma.botSession.upsert({
      where: { chatId: key },
      update: { data: value as object },
      create: { chatId: key, data: value as object },
    });
  }

  async delete(key: string): Promise<void> {
    await prisma.botSession.deleteMany({ where: { chatId: key } });
  }
}

export function resetFlow(ctx: BotContext): void {
  ctx.session.flow = undefined;
}

export function setFlow(ctx: BotContext, flow: BotSessionData["flow"]): void {
  ctx.session.flow = flow;
}

export function getFlow(ctx: BotContext): BotSessionData["flow"] {
  return ctx.session.flow;
}