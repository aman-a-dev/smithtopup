import { webhookCallback } from "grammy";
import { bot } from "@/bot/bot";

export const runtime = "nodejs";
export const maxDuration = 60;

const handleUpdate = bot ? webhookCallback(bot, "std/http") : null;

export async function POST(req: Request): Promise<Response> {
  if (!handleUpdate) {
    return new Response("Bot not configured (BOT_TOKEN missing)", { status: 503 });
  }

  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (secret) {
    const provided = req.headers.get("x-telegram-bot-api-secret-token");
    if (provided !== secret) {
      return new Response("Unauthorized", { status: 401 });
    }
  }

  try {
    return await handleUpdate(req);
  } catch (err) {
    console.error("[bot/webhook] error:", err);
    return new Response("Internal error", { status: 500 });
  }
}

export async function GET(): Promise<Response> {
  return new Response("Telegram webhook endpoint. POST only.", { status: 200 });
}