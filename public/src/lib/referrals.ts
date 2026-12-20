import "server-only";
import prisma from "@/lib/prisma";
import { TELEGRAM_BOT_USERNAME, REFERRAL_REWARD_ETB } from "./constants"
import { notifyReferralUpdate } from "@/lib/telegram"



/** Attribute a newly registered Telegram user and reward the inviter once. */
export async function attributeReferral(
  invitedTelegramId: string,
  inviterTelegramId: string | null | undefined,
  isNewRegistration: boolean,
) {
  if (!isNewRegistration || !inviterTelegramId || invitedTelegramId === inviterTelegramId) return false;

  const attributed = await prisma.$transaction(async (tx) => {
    const [invited, inviter] = await Promise.all([
      tx.user.findUnique({ where: { telegramId: invitedTelegramId }, select: { id: true, referredById: true } }),
      tx.user.findUnique({ where: { telegramId: inviterTelegramId }, select: { id: true } }),
    ]);
    if (!invited || !inviter || invited.referredById) return false;

    const claimed = await tx.user.updateMany({
      where: { id: invited.id, referredById: null },
      data: { referredById: inviter.id },
    });
    if (claimed.count !== 1) return false;

    await tx.user.update({
      where: { id: inviter.id },
      data: { balance: { increment: REFERRAL_REWARD_ETB } },
    });
    return true;
  });
  if (attributed) await notifyReferralUpdate(inviterTelegramId);
  return attributed;
}

export function getReferralBotUsername() {
  return (TELEGRAM_BOT_USERNAME || "@smithgametopup_bot").replace(/^@/, "");
}
