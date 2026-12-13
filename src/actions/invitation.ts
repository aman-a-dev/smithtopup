"use server";

import prisma from "@/lib/prisma";
import { requireUser } from "@/lib/auth/get-user";
import { getReferralBotUsername } from "@/lib/referrals";
import { REFERRAL_REWARD_ETB } from "@/lib/constants"


export async function getInvitationData() {
  const user = await requireUser();
  const [referrals, inviter] = await Promise.all([
    prisma.user.findMany({
      where: { referredById: user.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, avatar: true, name: true, username: true, createdAt: true },
    }),
    prisma.user.findUnique({ where: { id: user.id }, select: { balance: true, telegramId: true } }),
  ]);

  return {
    referralLink: `https://t.me/${getReferralBotUsername()}?startapp=${user.telegramId}`,
    balanceEtb: Number(inviter?.balance ?? 0),
    rewardPerReferralEtb: REFERRAL_REWARD_ETB,
    referrals: referrals.map((referral) => ({
      id: referral.id,
      avatar: referral.avatar,
      name: referral.name || (referral.username ? `@${referral.username}` : "Telegram user"),
      username: referral.username,
      joinedAt: referral.createdAt.toISOString(),
    })),
  };
}
