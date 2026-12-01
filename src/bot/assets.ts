import { InputFile } from "grammy";
import { existsSync } from "node:fs";
import path from "node:path";
import type { BotContext } from "./context";

export function publicUrl(name: string): string | null {
  const base =
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "");
  if (!base) return null;
  return `${base.replace(/\/+$/, "")}/${name}`;
}

function localPath(name: string): string | null {
  const p = path.join(process.cwd(), "public", name);
  return existsSync(p) ? p : null;
}

/** Sends a public/ asset as a photo, with graceful fallback. */
export async function sendAssetPhoto(
  ctx: BotContext,
  name: string,
  caption: string,
  extra?: Record<string, unknown>,
): Promise<boolean> {
  const url = publicUrl(name);
  if (url) {
    try {
      await ctx.replyWithPhoto(url, { caption, ...extra });
      return true;
    } catch {
      /* fall through */
    }
  }
  const local = localPath(name);
  if (local) {
    try {
      await ctx.replyWithPhoto(new InputFile(local), { caption, ...extra });
      return true;
    } catch {
      /* fall through */
    }
  }
  return false;
}

/** Sends a public/ asset as an animation (GIF). */
export async function sendAssetAnimation(
  ctx: BotContext,
  name: string,
  caption: string,
  extra?: Record<string, unknown>,
): Promise<boolean> {
  const url = publicUrl(name);
  if (url) {
    try {
      await ctx.replyWithAnimation(url, { caption, ...extra });
      return true;
    } catch {
      /* fall through */
    }
  }
  const local = localPath(name);
  if (local) {
    try {
      await ctx.replyWithAnimation(new InputFile(local), { caption, ...extra });
      return true;
    } catch {
      /* fall through */
    }
  }
  return false;
}