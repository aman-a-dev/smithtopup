import { InputFile } from "grammy";
import { existsSync } from "node:fs";
import path from "node:path";
import type { BotContext } from "./context";

// Telegram file_ids are reusable across chats for the same bot, so a
// module-level cache saves a re-upload on every call after the first.
const photoFileCache = new Map<string, string>();
const animationFileCache = new Map<string, string>();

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

/** Sends a public/ asset as a photo, with caching + graceful fallback. */
export async function sendAssetPhoto(
  ctx: BotContext,
  name: string,
  caption: string,
  extra?: Record<string, unknown>,
): Promise<boolean> {
  // 1. Try cached file_id
  const cached = photoFileCache.get(name);
  if (cached) {
    try {
      await ctx.replyWithPhoto(cached, { caption, ...extra });
      return true;
    } catch {
      photoFileCache.delete(name);
    }
  }

  // 2. Try URL (and cache the resulting file_id)
  const url = publicUrl(name);
  if (url) {
    try {
      const msg = await ctx.replyWithPhoto(url, { caption, ...extra });
      const photos = msg.photo;
      if (photos?.length) {
        photoFileCache.set(name, photos[photos.length - 1].file_id);
      }
      return true;
    } catch {
      /* fall through */
    }
  }

  // 3. Try local file
  const local = localPath(name);
  if (local) {
    try {
      const msg = await ctx.replyWithPhoto(new InputFile(local), {
        caption,
        ...extra,
      });
      const photos = msg.photo;
      if (photos?.length) {
        photoFileCache.set(name, photos[photos.length - 1].file_id);
      }
      return true;
    } catch {
      /* fall through */
    }
  }

  return false;
}

/** Sends a public/ asset as an animation (GIF), with caching + fallback. */
export async function sendAssetAnimation(
  ctx: BotContext,
  name: string,
  caption: string,
  extra?: Record<string, unknown>,
): Promise<boolean> {
  const cached = animationFileCache.get(name);
  if (cached) {
    try {
      await ctx.replyWithAnimation(cached, { caption, ...extra });
      return true;
    } catch {
      animationFileCache.delete(name);
    }
  }

  const url = publicUrl(name);
  if (url) {
    try {
      const msg = await ctx.replyWithAnimation(url, { caption, ...extra });
      const anim = msg.animation;
      if (anim?.file_id) {
        animationFileCache.set(name, anim.file_id);
      }
      return true;
    } catch {
      /* fall through */
    }
  }

  const local = localPath(name);
  if (local) {
    try {
      const msg = await ctx.replyWithAnimation(new InputFile(local), {
        caption,
        ...extra,
      });
      const anim = msg.animation;
      if (anim?.file_id) {
        animationFileCache.set(name, anim.file_id);
      }
      return true;
    } catch {
      /* fall through */
    }
  }

  return false;
}