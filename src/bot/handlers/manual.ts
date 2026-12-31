import { randomUUID } from "node:crypto";
import type { Bot } from "grammy";
import { InlineKeyboard } from "grammy";
import prisma from "@/lib/prisma";
import { formatPrice } from "@/lib/utils";
import { CHECKOUT_TERMS_BOT as CHECKOUT_TERMS } from "@/lib/constants";
import type { BotContext } from "../context";
import { addCatalogButton, manualQuantityKeyboard, navRow, termsKeyboard } from "../keyboards";
import { resetFlow, setFlow } from "../session";
import { safeEditOrSend } from "../helpers/render";
import { EMOJI, EMOJI_ID } from "../emoji";
import { createAwaitingManualOrderBot, getManualCategoriesBot, getManualNodeBot } from "@/actions/manual-bot";
import { showPaymentMethodPicker } from "./buy";

function escapeHtml(value: string) {
  return value.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
}

function manualEmoji(emojiId?: string | null, icon?: string | null) {
  const fallback = escapeHtml(icon?.trim() || "📦");
  const customId = emojiId?.trim();
  return customId && /^\d+$/.test(customId)
    ? `<tg-emoji emoji-id="${customId}">${fallback}</tg-emoji>`
    : fallback;
}

function manualImageUrl(imageUrl?: string | null) {
  const value = imageUrl?.trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  const url = new URL(`https://shop2topup.com/api/public/img/${value.replace(/^\/+/, "")}`);
  url.searchParams.set("w", "800");
  url.searchParams.set("q", "80");
  return url.toString();
}

export async function showManualCategories(ctx: BotContext) {
  resetFlow(ctx);
  setFlow(ctx, { step: "browsing-manual-categories" });
  const categories = await getManualCategoriesBot();
  const kb = new InlineKeyboard();
  for (const c of categories) {
    addCatalogButton(kb, `${c.name} (${c.children.length})`, `manual:cat:${c.id}`, c.emojiId, c.icon).row();
  }
  kb.text("Home", "nav:home").icon(EMOJI_ID.home);
  const text = categories.length
    ? [`${EMOJI.sparkles} <b>Manual products</b>`, "", "These are fulfilled manually by our team (e.g. accounts). Choose a category:", "", ...categories.map((c) => `${manualEmoji(c.emojiId, c.icon)} <b>${escapeHtml(c.name)}</b> — ${c.children.length} products`)].join("\n")
    : `${EMOJI.sparkles} <b>Manual products</b>\n\n${EMOJI.info} <b>No manual categories available right now.</b>`;
  await safeEditOrSend(ctx, text, kb);
}

export async function showManualNode(ctx: BotContext, id: string) {
  const node = await getManualNodeBot(id);
  if (!node) {
    await safeEditOrSend(ctx, `${EMOJI.warning} <b>Manual category not found.</b>`, navRow());
    return showManualCategories(ctx);
  }
  setFlow(ctx, { step: "browsing-manual-products", manualParentId: id, isManual: true });
  const kb = new InlineKeyboard();
  for (const child of node.children) {
    if (child.isCategory) {
      addCatalogButton(kb, child.name, `manual:cat:${child.id}`, child.emojiId, child.icon).row();
    } else {
      addCatalogButton(kb, `${child.name} — ${formatPrice(Number(child.priceEtb))}`, `manual:prod:${child.id}`, child.emojiId, child.icon).row();
    }
  }
  kb.text("Back", "nav:back").icon(EMOJI_ID.back)
    .text("Cancel", "nav:cancel").icon(EMOJI_ID.cancel)
    .text("Home", "nav:home").icon(EMOJI_ID.home);
  const lines = [
    `${manualEmoji(node.emojiId, node.icon)} <b>${escapeHtml(node.name)}</b>`,
    node.description ? escapeHtml(node.description) : "",
    "",
    node.children.length ? "<b>Choose a product:</b>" : `${EMOJI.info} <b>No products here yet.</b>`,
  ].filter(Boolean).join("\n");
  const imageUrl = manualImageUrl(node.imageUrl);
  await safeEditOrSend(ctx, lines, kb, imageUrl ? { type: "photo", url: imageUrl } : undefined);
}

async function showManualQuantity(ctx: BotContext) {
  const flow = ctx.session.flow;
  if (!flow?.manualProductId || !flow.quantitySelectionId) return;
  const product = await prisma.manualProduct.findFirst({ where: { id: flow.manualProductId, isActive: true, isCategory: false } });
  if (!product) { resetFlow(ctx); await safeEditOrSend(ctx, `${EMOJI.warning} <b>Product not found or unavailable.</b>`, navRow()); return; }
  const quantity = Math.max(1, Math.min(99, Math.trunc(flow.quantity ?? 1)));
  const unit = Number(product.priceEtb);
  setFlow(ctx, { ...flow, manualProductName: product.name, manualUnitPriceEtb: unit, quantity });
  const imageUrl = manualImageUrl(product.imageUrl);
  await safeEditOrSend(ctx, [
    `${manualEmoji(product.emojiId, product.icon)} <b>${escapeHtml(product.name)}</b>`, "",
    `${EMOJI.money} <b>Unit price:</b> ${formatPrice(unit)}`,
    `${EMOJI.shoppingBag} <b>Quantity:</b> ${quantity}`,
    `${EMOJI.diamond} <b>Total:</b> ${formatPrice(unit * quantity)}`, "",
    "<b>Choose a quantity with − and +, then continue.</b>",
  ].join("\n"), manualQuantityKeyboard(quantity, flow.quantitySelectionId), imageUrl ? { type: "photo", url: imageUrl } : undefined);
}

export async function startManualBuy(ctx: BotContext, productId: string) {
  const product = await prisma.manualProduct.findFirst({ where: { id: productId, isActive: true, isCategory: false } });
  if (!product) { await safeEditOrSend(ctx, `${EMOJI.warning} <b>Product not found or unavailable.</b>`, navRow()); return; }
  setFlow(ctx, {
    step: "choose-manual-quantity", isManual: true, manualProductId: product.id,
    manualParentId: product.parentId, manualProductName: product.name,
    manualUnitPriceEtb: Number(product.priceEtb), quantity: 1,
    quantitySelectionId: randomUUID(), manualCredentials: {}, manualCredentialIndex: 0,
  });
  await showManualQuantity(ctx);
}

type CredField = { key: "email" | "username" | "password"; label: string };
function credentialFields(product: { requiresEmail: boolean; requiresUsername: boolean; requiresPassword: boolean }): CredField[] {
  const fields: CredField[] = [];
  if (product.requiresEmail) fields.push({ key: "email", label: "Email" });
  if (product.requiresUsername) fields.push({ key: "username", label: "Username" });
  if (product.requiresPassword) fields.push({ key: "password", label: "Password" });
  return fields;
}

async function askManualCredential(ctx: BotContext) {
  const flow = ctx.session.flow;
  if (!flow?.manualProductId) return;
  const product = await prisma.manualProduct.findFirst({ where: { id: flow.manualProductId, isActive: true, isCategory: false } });
  if (!product) { resetFlow(ctx); await safeEditOrSend(ctx, `${EMOJI.warning} <b>Product not found.</b>`, navRow()); return; }
  const fields = credentialFields(product);
  const idx = flow.manualCredentialIndex ?? 0;
  if (idx >= fields.length) {
    setFlow(ctx, { ...flow, step: "confirm-terms" });
    await safeEditOrSend(ctx, CHECKOUT_TERMS.join("\n\n"), termsKeyboard());
    return;
  }
  const field = fields[idx]!;
  setFlow(ctx, { ...flow, step: "enter-manual-credentials", manualCredentialIndex: idx });
  await safeEditOrSend(ctx, [
    `${EMOJI.sparkles} <b>Enter delivery details</b>`, "",
    `${manualEmoji(product.emojiId, product.icon)} <b>Package:</b> ${escapeHtml(product.name)} × ${flow.quantity ?? 1}`,
    `${EMOJI.diamond} <b>Total:</b> ${formatPrice(Number(product.priceEtb) * (flow.quantity ?? 1))}`, "",
    `<b>Please enter your ${field.label.toLowerCase()}.</b>`,
    field.key === "password" ? "<i>Only used to fulfil this order.</i>" : "",
  ].filter(Boolean).join("\n"), navRow());
}

async function handleManualCredentialInput(ctx: BotContext, text: string) {
  const flow = ctx.session.flow;
  if (!flow || flow.step !== "enter-manual-credentials" || !flow.manualProductId) return false;
  const product = await prisma.manualProduct.findFirst({ where: { id: flow.manualProductId, isActive: true, isCategory: false } });
  if (!product) return false;
  const fields = credentialFields(product);
  const idx = flow.manualCredentialIndex ?? 0;
  const field = fields[idx];
  if (!field) return false;
  const value = text.trim();
  if (!value) { await ctx.reply(`${EMOJI.warning} <b>Please enter your ${field.label.toLowerCase()}.</b>`, { parse_mode: "HTML" }); return true; }
  if (field.key === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    await ctx.reply(`${EMOJI.warning} <b>Please enter a valid email address.</b>`, { parse_mode: "HTML" }); return true;
  }
  const creds = { ...(flow.manualCredentials ?? {}), [field.key]: value };
  setFlow(ctx, { ...flow, manualCredentials: creds, manualCredentialIndex: idx + 1 });
  await askManualCredential(ctx);
  return true;
}

export async function createManualAfterTerms(ctx: BotContext) {
  const flow = ctx.session.flow;
  const user = ctx.state.user;
  if (!flow?.manualProductId || !user) return;
  const created = await createAwaitingManualOrderBot({
    userId: user.id, manualProductId: flow.manualProductId, quantity: flow.quantity ?? 1,
    email: flow.manualCredentials?.email, username: flow.manualCredentials?.username, password: flow.manualCredentials?.password,
  });
  if (!created.ok) { resetFlow(ctx); await safeEditOrSend(ctx, `${EMOJI.warning} <b>${escapeHtml(created.error)}</b>`, navRow()); return; }
  setFlow(ctx, { ...flow, step: "choose-payment-method", isManual: true, pendingManualOrderId: created.orderId, pendingManualOrderReference: created.reference, pendingAmountEtb: created.totalAmountEtb });
  await showPaymentMethodPicker(ctx);
}

export function registerManual(bot: Bot<BotContext>) {
  bot.callbackQuery("menu:manual", async (ctx) => { await ctx.answerCallbackQuery(); await showManualCategories(ctx); });
  bot.callbackQuery(/^manual:cat:(.+)$/, async (ctx) => { await ctx.answerCallbackQuery(); await showManualNode(ctx, ctx.match[1]!); });
  bot.callbackQuery(/^manual:prod:(.+)$/, async (ctx) => { await ctx.answerCallbackQuery(); await startManualBuy(ctx, ctx.match[1]!); });
  bot.callbackQuery(/^mbuy:quantity:decrease:([0-9a-f-]{36})$/i, async (ctx) => {
    const flow = ctx.session.flow;
    if (!flow || flow.quantitySelectionId !== ctx.match[1]) { await ctx.answerCallbackQuery({ text: "This picker has expired." }); return; }
    await ctx.answerCallbackQuery();
    setFlow(ctx, { ...flow, quantity: Math.max(1, (flow.quantity ?? 1) - 1) });
    await showManualQuantity(ctx);
  });
  bot.callbackQuery(/^mbuy:quantity:increase:([0-9a-f-]{36})$/i, async (ctx) => {
    const flow = ctx.session.flow;
    if (!flow || flow.quantitySelectionId !== ctx.match[1]) { await ctx.answerCallbackQuery({ text: "This picker has expired." }); return; }
    await ctx.answerCallbackQuery();
    setFlow(ctx, { ...flow, quantity: Math.min(99, (flow.quantity ?? 1) + 1) });
    await showManualQuantity(ctx);
  });
  bot.callbackQuery(/^mbuy:quantity:confirm:([0-9a-f-]{36})$/i, async (ctx) => {
    const flow = ctx.session.flow;
    if (!flow || flow.quantitySelectionId !== ctx.match[1] || !flow.manualProductId) { await ctx.answerCallbackQuery({ text: "This picker has expired." }); return; }
    await ctx.answerCallbackQuery();
    setFlow(ctx, { ...flow, manualCredentialIndex: 0, manualCredentials: {} });
    await askManualCredential(ctx);
  });
  bot.callbackQuery("manual:terms:accept", async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => null);
    if (ctx.session.flow?.step !== "confirm-terms" || !ctx.session.flow?.isManual) return;
    await createManualAfterTerms(ctx);
  });
  bot.on("message:text", async (ctx, next) => {
    if (ctx.session.flow?.step === "enter-manual-credentials") {
      const handled = await handleManualCredentialInput(ctx, ctx.message.text ?? "");
      if (handled) return;
    }
    return next();
  });
}
