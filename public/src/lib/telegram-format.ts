const TAG_RE = /<tg-emoji\s+emoji-id=["'](\d+)["']>([\s\S]*?)<\/tg-emoji>/gi;
const SAFE_TAG_RE = /^<tg-emoji\s+emoji-id="\d+">[^<>]{1,16}<\/tg-emoji>$/i;

export function countTelegramCharacters(value: string): number {
  return value.replace(TAG_RE, "$2").length;
}

export function sanitizeTelegramHtml(value: string): string {
  const placeholders: string[] = [];
  const withPlaceholders = value.replace(TAG_RE, (_full, id: string, fallback: string) => {
    const tag = `<tg-emoji emoji-id="${id}">${fallback}</tg-emoji>`;
    if (!SAFE_TAG_RE.test(tag)) return fallback;
    const token = `__TG_EMOJI_${placeholders.length}__`;
    placeholders.push(tag);
    return token;
  });
  const escaped = withPlaceholders.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return escaped.replace(/__TG_EMOJI_(\d+)__/g, (_full, index: string) => placeholders[Number(index)] ?? "");
}

export function premiumEmojiTag(id: string, fallback: string): string {
  return `<tg-emoji emoji-id="${id}">${fallback}</tg-emoji>`;
}
