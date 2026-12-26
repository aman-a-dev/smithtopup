import type { Bot } from "grammy";
import prisma from "@/lib/prisma";
import { formatPrice } from "@/lib/utils";
import type { BotContext } from "../context";
import { navRow } from "../keyboards";
import { resetFlow } from "../session";
import { safeEditOrSend } from "../helpers/render";
import { EMOJI } from "../emoji";
import { humanStatus } from "../helpers/format";

export async function showPayments(ctx: BotContext) {
  resetFlow(ctx);
  const user = ctx.state.user;
  if (!user) return;

  const payments = await prisma.payment.findMany({
    where: { OR: [{ order: { userId: user.id } }, { manualOrder: { userId: user.id } }] },
    orderBy: { createdAt: "desc" },
    take: 10,
    include: { order: true, manualOrder: { select: { reference: true, productName: true } } },
  });

  if (!payments.length) {
    await safeEditOrSend(
      ctx,
      `${EMOJI.money} <b>You haven't made any payments yet.</b>`,
      navRow(),
    );
    return;
  }

  const lines = [`${EMOJI.money} <b>Your recent payments</b>`, ""];
  for (const p of payments) {
    lines.push(
      `${EMOJI.file} <code>${p.receiptReference.slice(0, 24)}</code>${p.manualOrder && !p.order ? ` · Manual: ${p.manualOrder.productName}` : ""}\n` +
      `   <b>${humanStatus(p.status)}</b> · ${formatPrice(Number(p.amountEtb))} · ${p.createdAt.toLocaleDateString()}`,
    );
  }

  await safeEditOrSend(ctx, lines.join("\n"), navRow());
}

export function registerPayments(bot: Bot<BotContext>) {
  bot.command("payments", showPayments);
}


