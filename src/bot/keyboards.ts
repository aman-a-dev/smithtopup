import { InlineKeyboard, Keyboard } from "grammy";

// ── Reply keyboard (persistent) ────────────────────────────────────────
export const replyMainMenu = new Keyboard()
  .text("🛍 Products").text("📦 Orders").row()
  .text("⭐ Favourites").text("💳 Payments").row()
  .text("👤 Profile").text("💬 Support")
  .resized()
  .persistent();

// ── Inline keyboards ───────────────────────────────────────────────────

export function inlineMainMenu(): InlineKeyboard {
  return new InlineKeyboard()
    .text("🛍 Products", "menu:products")
    .text("📦 Orders", "menu:orders").row()
    .text("⭐ Favourites", "menu:favourites")
    .text("💳 Payments", "menu:payments").row()
    .text("👤 Profile", "menu:profile")
    .text("💬 Support", "menu:support");
}

export function navRow(): InlineKeyboard {
  return new InlineKeyboard()
    .text("◀ Back", "nav:back")
    .text("✖ Cancel", "nav:cancel")
    .text("🏠 Home", "nav:home");
}

export function categoriesKeyboard(
  categories: Array<{ id: string; name: string }>,
): InlineKeyboard {
  const kb = new InlineKeyboard();
  for (const c of categories) kb.text(c.name, `cat:${c.id}`).row();
  kb.text("✖ Cancel", "nav:cancel").text("🏠 Home", "nav:home");
  return kb;
}

export function productsKeyboard(
  products: Array<{ id: string; name: string; priceEtb: number }>,
  categoryId: string,
  page: number,
  totalPages: number,
): InlineKeyboard {
  const kb = new InlineKeyboard();
  for (const p of products) {
    kb.text(`${p.name} — ${p.priceEtb.toFixed(2)} ETB`, `prod:${p.id}`).row();
  }
  const nav: Array<[string, string]> = [];
  if (page > 1) nav.push(["◀ Prev", `cat:page:${categoryId}:${page - 1}`]);
  nav.push([`${page}/${totalPages}`, "noop"]);
  if (page < totalPages) nav.push(["Next ▶", `cat:page:${categoryId}:${page + 1}`]);
  if (nav.length) {
    nav.forEach(([label, data], i) => {
      if (i === 0) kb.text(label, data);
      else kb.text(label, data);
    });
    kb.row();
  }
  kb.text("◀ Back", "nav:back").text("✖ Cancel", "nav:cancel").text("🏠 Home", "nav:home");
  return kb;
}

export function confirmPlayerKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text("✅ Confirm", "buy:confirm").row()
    .text("◀ Back", "nav:back")
    .text("✖ Cancel", "nav:cancel")
    .text("🏠 Home", "nav:home");
}

export function paymentKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text("✖ Cancel", "nav:cancel")
    .text("🏠 Home", "nav:home")
    .row()
    .text("💬 Support", "menu:support");
}

export function successKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text("📦 View orders", "menu:orders")
    .text("🏠 Home", "nav:home");
}

export function failureKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text("💬 Support", "menu:support")
    .text("🏠 Home", "nav:home");
}