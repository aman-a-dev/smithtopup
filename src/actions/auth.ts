"use server"

import prisma from "@/lib/prisma"
import { setSessionCookie } from "@/lib/auth/session"
import { displayName, validateTelegramInitData } from "@/lib/auth/telegram"
import { attributeReferral } from "@/lib/referrals"

export type TelegramAuthResult =
  | {
    ok: true
    userId: string
    name: string
    avatar: string | null
    role: "USER" | "ADMIN"
  }
  | { ok: false; error: string }

export async function authenticateTelegram(
  initData: string,
): Promise<TelegramAuthResult> {
  const result = validateTelegramInitData(initData)
  if (!result.ok) return result

  const { user, startParam } = result

  // Only a first-time account creation can earn a referral reward.
  const existingUser = await prisma.user.findUnique({
    where: { telegramId: String(user.id) },
    select: { id: true },
  });
  const isNewRegistration = !existingUser;

  // `first_name` is required by `telegramUserSchema`, so this is always a string.
  const name = displayName(user)
  const avatar = user.photo_url ?? null
  const username = user.username ?? null

  const saved = await prisma.user.upsert({
    where: { telegramId: String(user.id) },
    update: { name, avatar, username },
    create: {
      telegramId: String(user.id),
      name,
      avatar,
      username,
    },
    select: { id: true, name: true, avatar: true, role: true },
  })

  await attributeReferral(String(user.id), startParam, isNewRegistration)

  await setSessionCookie(saved.id)

  return {
    ok: true,
    userId: saved.id,
    name: saved.name ?? name,
    avatar: saved.avatar,
    role: saved.role,
  }
}
