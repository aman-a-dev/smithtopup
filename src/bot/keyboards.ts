import { InlineKeyboard, Keyboard } from "grammy";
import { EMOJI_ID } from "./emoji";
import { PAYMENT_METHODS } from "@/lib/payment-methods";

// ── Reply keyboard (persistent) — labels are plain, icons are premium ──
export const replyMainMenu = new Keyboard()
  .text("Products").icon(EMOJI_ID.products)
  .text("Orders").icon(EMOJI_ID.orders).row()
  .text("Favourites").icon(EMOJI_ID.favourites)
  .text("Payments").icon(EMOJI_ID.payments).row()
  .text("Profile").icon(EMOJI_ID.profile)
  .text("Referrals").icon(EMOJI_ID.referrals).row()
  .text("How to use").icon(EMOJI_ID.howToUse)
  .text("Support").icon(EMOJI_ID.support)
  .resized()
  .persistent();
// ── Inline keyboards ───────────────────────────────────────────────────

export function inlineMainMenu(): InlineKeyboard {
  return new InlineKeyboard()
    .text("Products", "menu:products").icon(EMOJI_ID.products)
    .text("Orders", "menu:orders").icon(EMOJI_ID.orders).row()
    .text("Favourites", "menu:favourites").icon(EMOJI_ID.favourites)
    .text("Payments", "menu:payments").icon(EMOJI_ID.payments).row()
    .text("Profile", "menu:profile").icon(EMOJI_ID.profile)
    .text("Referrals", "menu:referrals").icon(EMOJI_ID.referrals).row()
    .text("How to use", "menu:howto").icon(EMOJI_ID.howToUse)
    .text("Support", "menu:support").icon(EMOJI_ID.support);
}

export function navRow(): InlineKeyboard {
  return new InlineKeyboard()
    .text("Back", "nav:back").icon(EMOJI_ID.back)
    .text("Cancel", "nav:cancel").icon(EMOJI_ID.cancel)
    .text("Home", "nav:home").icon(EMOJI_ID.home);
}

export function categoriesKeyboard(
  categories: Array<{
    id: string;
    name: string;
    emojiId?: string | null;
    icon?: string | null;
  }>,
): InlineKeyboard {
  const kb = new InlineKeyboard();
  for (const c of categories) {
    addCatalogButton(kb, c.name, `cat:${c.id}`, c.emojiId, c.icon).row();
  }
  kb.text("Cancel", "nav:cancel")
    .icon(EMOJI_ID.cancel)
    .text("Home", "nav:home")
    .icon(EMOJI_ID.home);
  return kb;
}

/** Premium IDs belong in Telegram's button icon field; normal emoji stay in
 * the label as the fallback when a catalog row has no valid custom ID. */
export function addCatalogButton(
  keyboard: InlineKeyboard,
  label: string,
  callbackData: string,
  emojiId?: string | null,
  fallbackIcon?: string | null,
): InlineKeyboard {
  const customEmojiId = emojiId?.trim();
  const isValidCustomEmojiId = Boolean(customEmojiId && /^\d+$/.test(customEmojiId));
  const fallback = fallbackIcon?.trim() || "📦";
  const button = keyboard.text(
    isValidCustomEmojiId ? label : `${fallback} ${label}`,
    callbackData,
  );
  if (isValidCustomEmojiId) button.icon(customEmojiId!);
  return button;
}

export function productsKeyboard(
  products: Array<{ id: string; name: string; priceEtb: number }>,
  categoryId: string,
  page: number,
  totalPages: number,
): InlineKeyboard {
  const kb = new InlineKeyboard();
  for (const p of products) {
    kb.text(`${p.name} — ${p.priceEtb.toFixed(2)} ETB`, `prod:${p.id}`)
      .icon(EMOJI_ID.box)
      .row();
  }
  if (page > 1) {
    kb.text("Prev", `cat:page:${categoryId}:${page - 1}`)
      .icon(EMOJI_ID.back);
  }
  if (page < totalPages) {
    kb.text("Next", `cat:page:${categoryId}:${page + 1}`);
  }
  kb.row()
    .text("Back", "nav:back").icon(EMOJI_ID.back)
    .text("Cancel", "nav:cancel").icon(EMOJI_ID.cancel)
    .text("Home", "nav:home").icon(EMOJI_ID.home);
  return kb;
}

export function quantityKeyboard(quantity: number, selectionId: string): InlineKeyboard {
  return new InlineKeyboard()
    .text("−", `buy:quantity:decrease:${selectionId}`)
    .text(String(quantity), "noop")
    .text("+", `buy:quantity:increase:${selectionId}`)
    .row()
    .text("Continue", `buy:quantity:confirm:${selectionId}`).icon(EMOJI_ID.confirm)
    .row()
    .text("Back", "nav:back").icon(EMOJI_ID.back)
    .text("Cancel", "nav:cancel").icon(EMOJI_ID.cancel)
    .text("Home", "nav:home").icon(EMOJI_ID.home);
}

export function confirmPlayerKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text("Confirm", "buy:confirm").icon(EMOJI_ID.confirm).row()
    .text("Back", "nav:back").icon(EMOJI_ID.back)
    .text("Cancel", "nav:cancel").icon(EMOJI_ID.cancel)
    .text("Home", "nav:home").icon(EMOJI_ID.home);
}

export function paymentKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text("Payment guide", "payment:guide").row()
    .text("Cancel", "nav:cancel").icon(EMOJI_ID.cancel)
    .text("Home", "nav:home").icon(EMOJI_ID.home)
    .row()
    .text("Support", "menu:support").icon(EMOJI_ID.support);
}

export function successKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text("View orders", "menu:orders").icon(EMOJI_ID.orders)
    .text("Home", "nav:home").icon(EMOJI_ID.home);
}

export function failureKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text("Support", "menu:support").icon(EMOJI_ID.support)
    .text("Home", "nav:home").icon(EMOJI_ID.home);
}
export function termsKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text("Agree & continue", "terms:accept").icon(EMOJI_ID.confirm)
    .text("Cancel", "terms:cancel").icon(EMOJI_ID.cancel);
}

/** Bank picker for the bot. Premium emoji icons on each button; the
 * currently chosen bank gets a check. Detection from the receipt URL
 * still wins if the customer pastes a receipt from another bank. */
export function paymentMethodKeyboard(selected?: string | null): InlineKeyboard {
  const kb = new InlineKeyboard();
  for (const m of PAYMENT_METHODS) {
    const label = selected === m.key ? `✓ ${m.label}` : m.label;
    const btn = kb.text(label, `paymethod:${m.key}`);
    if (m.premiumEmojiId) btn.icon(m.premiumEmojiId);
    kb.row();
  }
  kb.text("Payment guide", "payment:guide").row()
    .text("Cancel", "nav:cancel").icon(EMOJI_ID.cancel)
    .text("Home", "nav:home").icon(EMOJI_ID.home);
  return kb;
}

export function manualQuantityKeyboard(quantity: number, selectionId: string): InlineKeyboard {
  return new InlineKeyboard()
    .text("−", `mbuy:quantity:decrease:${selectionId}`)
    .text(String(quantity), "noop")
    .text("+", `mbuy:quantity:increase:${selectionId}`)
    .row()
    .text("Continue", `mbuy:quantity:confirm:${selectionId}`).icon(EMOJI_ID.confirm)
    .row()
    .text("Back", "nav:back").icon(EMOJI_ID.back)
    .text("Cancel", "nav:cancel").icon(EMOJI_ID.cancel)
    .text("Home", "nav:home").icon(EMOJI_ID.home);
}
