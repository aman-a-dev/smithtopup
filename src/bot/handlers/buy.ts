import { randomUUID } from "node:crypto";
import type { Bot } from "grammy";
import prisma from "@/lib/prisma";
import { formatPrice } from "@/lib/utils";
import { PAYMENTNAME, PAYMENTNUMBER, PAYMENT_GUIDE_TEXT, SUPPORTLINK, CHECKOUT_TERMS_BOT as CHECKOUT_TERMS } from "@/lib/constants";
import type { BotContext, FlowField } from "../context";
import {
  confirmPlayerKeyboard,
  quantityKeyboard,
  successKeyboard,
  navRow,
  termsKeyboard,
  paymentMethodKeyboard,
} from "../keyboards";
import { resetFlow, setFlow } from "../session";
import { publicUrl } from "../assets";
import { safeEditOrSend } from "../helpers/render";
import { EMOJI } from "../emoji";
import {
  validatePlayerForProductBot,
  getProductRequirementsBot,
  createAwaitingOrderBot,
  submitReceiptForOrderBot,
} from "@/actions/bot";
import { humanStatus } from "../helpers/format";
import { extractReceiptUrlFromInput, receiptProviderLabel } from "@/lib/receipt-url";
import { isPaymentMethodKey, paymentMethodByKey } from "@/lib/payment-methods";
import { submitManualReceiptBot } from "@/actions/manual-bot";

const MAX_PURCHASE_QUANTITY = 99;

// ─────────────────────────────────────────────
// Entry
// ─────────────────────────────────────────────

export async function startBuyFlow(
  ctx: BotContext,
  productId: string,
  opts: { productPage?: number; quantity?: number } = {},
) {
  const product = await prisma.product.findFirst({
    where: { id: productId, isActive: true, inStock: true },
    include: { category: { include: { bigCategory: true } } },
  });

  // 🔴 Bug fix #1: was "Category not found"
  if (!product) {
    await safeEditOrSend(
      ctx,
      `${EMOJI.warning} <b>Product not found or unavailable.</b>`,
      navRow(),
    );
    return;
  }

  // ── Voucher: skip player verification entirely ──
  if (product.productType === "VOUCHER") {
    await startVoucherPurchase(ctx, product, opts);
    return;
  }

  // ── Top-up: normal verification flow ──
  const fields = await getProductRequirementsBot(product.id);

  const flowFields: FlowField[] = (fields ?? []).map((f) => ({
    name: f.fieldName,
    label: f.placeholder ?? f.fieldName,
    kind:
      f.dataType === "NUMBER"
        ? "number"
        : f.dataType === "SINGLE_SELECT"
          ? "single_select"
          : "text",
    options: Array.isArray(f.selectOptions)
      ? (f.selectOptions as string[])
      : undefined,
  }));

  // 🔴 Bug fix #2: was "Category not found"
  if (flowFields.length === 0) {
    await safeEditOrSend(
      ctx,
      `${EMOJI.warning} <b>This product cannot be purchased right now.</b>`,
      navRow(),
    );
    return;
  }

  setFlow(ctx, {
    step: opts.quantity === undefined ? "choose-quantity" : "enter-player-id",
    bigCategoryId: product.category.bigCategory.id,
    bigCategoryName: product.category.bigCategory.name,
    categoryId: product.categoryId,
    categoryName: product.category.name,
    productPage: opts.productPage ?? 1,
    productId: product.id,
    productName: product.name,
    requirementFields: flowFields,
    requirements: {},
    currentFieldIndex: 0,
    quantity: opts.quantity ?? 1,
    quantitySelectionId: opts.quantity === undefined ? randomUUID() : undefined,
  });

  if (opts.quantity === undefined) {
    await showQuantitySelector(ctx);
  } else {
    await askForField(ctx, 0, product.name, Number(product.sellPriceEtb));
  }
}

// ─────────────────────────────────────────────
// Voucher path
// ─────────────────────────────────────────────

async function startVoucherPurchase(
  ctx: BotContext,
  product: {
    id: string;
    name: string;
    sellPriceEtb: unknown;
    categoryId: string;
    category: { name: string; bigCategory: { id: string; name: string } };
  },
  opts: { productPage?: number },
) {
  const user = ctx.state.user;
  // 🔴 Bug fix #3: was "Category not found"
  if (!user) {
    await safeEditOrSend(
      ctx,
      `${EMOJI.warning} <b>Couldn't load your account. Please try /start.</b>`,
      navRow(),
    );
    return;
  }

  setFlow(ctx, {
    step: "choose-quantity",
    bigCategoryId: product.category.bigCategory.id,
    bigCategoryName: product.category.bigCategory.name,
    categoryId: product.categoryId,
    categoryName: product.category.name,
    productPage: opts.productPage ?? 1,
    productId: product.id,
    productName: product.name,
    quantity: 1,
    quantitySelectionId: randomUUID(),
    requirements: {},
  });
  await showQuantitySelector(ctx);
}


async function showCheckoutTerms(ctx: BotContext) {
  await safeEditOrSend(ctx, CHECKOUT_TERMS.join("\n\n"), termsKeyboard());
}

function escapeHtml(value: string) {
  return value.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
}

async function showQuantitySelector(ctx: BotContext) {
  const flow = ctx.session.flow;
  if (!flow || flow.step !== "choose-quantity" || !flow.productId) return;

  const product = await prisma.product.findFirst({
    where: { id: flow.productId, isActive: true, inStock: true },
    select: { name: true, sellPriceEtb: true },
  });

  if (!product) {
    resetFlow(ctx);
    await safeEditOrSend(
      ctx,
      `${EMOJI.warning} <b>Product not found or unavailable.</b>`,
      navRow(),
    );
    return;
  }

  const quantity = Math.max(
    1,
    Math.min(MAX_PURCHASE_QUANTITY, Math.trunc(flow.quantity ?? 1)),
  );
  const selectionId = flow.quantitySelectionId;
  if (!selectionId) {
    resetFlow(ctx);
    await safeEditOrSend(ctx, `${EMOJI.warning} <b>This quantity picker has expired. Please choose the product again.</b>`, navRow());
    return;
  }
  if (quantity !== flow.quantity) setFlow(ctx, { ...flow, quantity });

  const unitPrice = Number(product.sellPriceEtb);
  const text = [
    `${EMOJI.box} <b>${escapeHtml(product.name)}</b>`,
    "",
    `${EMOJI.money} <b>Unit price:</b> ${formatPrice(unitPrice)}`,
    `${EMOJI.shoppingBag} <b>Quantity:</b> ${quantity}`,
    `${EMOJI.diamond} <b>Total:</b> ${formatPrice(unitPrice * quantity)}`,
    "",
    "<b>Choose a quantity with − and +, then continue.</b>",
  ].join("\n");

  await safeEditOrSend(ctx, text, quantityKeyboard(quantity, selectionId));
}

async function handleQuantityChange(ctx: BotContext, delta: -1 | 1, selectionId: string) {
  const flow = ctx.session.flow;
  if (!flow || flow.step !== "choose-quantity" || flow.quantitySelectionId !== selectionId) {
    await ctx.answerCallbackQuery({ text: "This quantity picker has expired." });
    return;
  }

  const current = Math.max(
    1,
    Math.min(MAX_PURCHASE_QUANTITY, Math.trunc(flow.quantity ?? 1)),
  );
  const next = Math.max(1, Math.min(MAX_PURCHASE_QUANTITY, current + delta));
  if (next === current) {
    await ctx.answerCallbackQuery({
      text: delta < 0 ? "Minimum quantity is 1." : `Maximum quantity is ${MAX_PURCHASE_QUANTITY}.`,
    });
    return;
  }

  await ctx.answerCallbackQuery();
  setFlow(ctx, { ...flow, quantity: next });
  await showQuantitySelector(ctx);
}

async function handleQuantityConfirm(ctx: BotContext, selectionId: string) {
  const flow = ctx.session.flow;
  if (!flow || flow.step !== "choose-quantity" || !flow.productId || flow.quantitySelectionId !== selectionId) {
    await ctx.answerCallbackQuery({ text: "This quantity picker has expired." });
    return;
  }

  const product = await prisma.product.findFirst({
    where: { id: flow.productId, isActive: true, inStock: true },
    select: { name: true, productType: true, sellPriceEtb: true },
  });
  if (!product) {
    await ctx.answerCallbackQuery();
    resetFlow(ctx);
    await safeEditOrSend(
      ctx,
      `${EMOJI.warning} <b>Product not found or unavailable.</b>`,
      navRow(),
    );
    return;
  }

  const quantity = Math.max(
    1,
    Math.min(MAX_PURCHASE_QUANTITY, Math.trunc(flow.quantity ?? 1)),
  );
  await ctx.answerCallbackQuery();

  if (product.productType === "VOUCHER") {
    const nextFlow = { ...flow, productName: product.name, quantity, step: "confirm-terms" as const };
    setFlow(ctx, nextFlow);
    await showCheckoutTerms(ctx);
    return;
  }

  const nextFlow = { ...flow, productName: product.name, quantity, step: "enter-player-id" as const };
  setFlow(ctx, nextFlow);
  await askForField(ctx, 0, product.name, Number(product.sellPriceEtb));
}

async function createVoucherAfterTerms(ctx: BotContext, flow: NonNullable<BotContext["session"]["flow"]>) {
  const user = ctx.state.user;
  if (!user || !flow.productId) return;
  const quantity = flow.quantity ?? 1;
  const created = await createAwaitingOrderBot({ userId: user.id, productId: flow.productId, quantity, requirements: {} });
  if (!created.ok) { resetFlow(ctx); await safeEditOrSend(ctx, `${EMOJI.warning} <b>${created.error}</b>`, navRow()); return; }
  setFlow(ctx, { ...flow, step: "enter-receipt", pendingOrderId: created.orderId, pendingOrderReference: created.reference, pendingAmountEtb: created.totalAmountEtb });
  const payText = [
    `${EMOJI.diamond} <b>Complete payment</b>`, "",
    `${EMOJI.gift} <b>You're buying ${quantity}× ${escapeHtml(flow.productName ?? "voucher")}</b> — digital voucher${quantity === 1 ? "" : "s"}.`, "",
    `<b>Pay ${formatPrice(created.totalAmountEtb)} or more (extra is a tip) to:</b>`,
    `${EMOJI.geoPin} <code>${PAYMENTNUMBER}</code> — <b>${PAYMENTNAME.join(" or ")}</b>`, "",
    `<b>Methods:</b> <tg-emoji emoji-id='5960632377339285724'>💸</tg-emoji>  Telebirr,<tg-emoji emoji-id='5960523624472385611'>💸</tg-emoji> COOPay Ebirr, or Kaafi Ebirr. After paying, reply with the payment message or receipt URL.`, "",
    `${EMOJI.file} <b>Order ref:</b> <code>${created.reference}</code>`, "",
    `${EMOJI.info} <b>You'll receive your voucher code as soon as payment is verified.</b>`,
  ].join("\n");
  const gifUrl = publicUrl("pay.gif");
  await safeEditOrSend(ctx, payText, paymentMethodKeyboard(flow.chosenPaymentMethod ?? null), gifUrl ? { type: "animation", url: gifUrl } : undefined);
}

// ─────────────────────────────────────────────
// Top-up: per-field prompt
// ─────────────────────────────────────────────

async function askForField(
  ctx: BotContext,
  index: number,
  productName: string,
  priceEtb: number,
) {
  const flow = ctx.session.flow;
  if (!flow?.requirementFields) return;
  const field = flow.requirementFields[index];
  if (!field) return;

  const caption = [
    `${EMOJI.sparkles} <b>Enter delivery details</b>`,
    "",
    `${EMOJI.box} <b>Package:</b> ${escapeHtml(productName)}`,
    `${EMOJI.money} <b>Unit price:</b> ${formatPrice(priceEtb)}`,
    `${EMOJI.shoppingBag} <b>Quantity:</b> ${flow.quantity ?? 1}`,
    `${EMOJI.diamond} <b>Total:</b> ${formatPrice(priceEtb * (flow.quantity ?? 1))}`,
    "",
    `<b>Please enter</b> ${field.label}.`,
  ].join("\n");

  await safeEditOrSend(ctx, caption, navRow());
}

// ─────────────────────────────────────────────
// Top-up: text handler
// ─────────────────────────────────────────────

async function handlePlayerIdInput(ctx: BotContext, text: string) {
  const flow = ctx.session.flow;
  if (!flow || flow.step !== "enter-player-id") return false;
  if (!flow.requirementFields) return false;

  const idx = flow.currentFieldIndex ?? 0;
  const field = flow.requirementFields[idx];
  if (!field) return false;

  const value = text.trim();
  if (!value) {
    await ctx.reply(
      `${EMOJI.warning} <b>Please enter a value for ${field.label}.</b>`,
      { parse_mode: "HTML" },
    );
    return true;
  }

  if (field.kind === "number" && !/^\d+$/.test(value)) {
    await ctx.reply(
      `${EMOJI.warning} <b>${field.label} must contain digits only. Try again.</b>`,
      { parse_mode: "HTML" },
    );
    return true;
  }

  if (
    field.kind === "single_select" &&
    field.options?.length &&
    !field.options.includes(value)
  ) {
    await ctx.reply(
      `${EMOJI.warning} <b>Please choose one of: ${field.options.join(", ")}</b>`,
      { parse_mode: "HTML" },
    );
    return true;
  }

  const requirements = { ...(flow.requirements ?? {}), [field.name]: value };
  const nextIndex = idx + 1;

  if (nextIndex < flow.requirementFields.length) {
    setFlow(ctx, { ...flow, requirements, currentFieldIndex: nextIndex });
    const product = await prisma.product.findUnique({
      where: { id: flow.productId! },
    });
    await askForField(
      ctx,
      nextIndex,
      flow.productName ?? "Product",
      Number(product?.sellPriceEtb ?? 0),
    );
    return true;
  }

  setFlow(ctx, { ...flow, requirements, currentFieldIndex: nextIndex });
  await verifyPlayer(ctx, flow.productId!, requirements);
  return true;
}

async function verifyPlayer(
  ctx: BotContext,
  productId: string,
  requirements: Record<string, string>,
) {
  const loading = await ctx.reply(
    `${EMOJI.clock} <b>Verifying your player ID…</b>`,
    { parse_mode: "HTML" },
  );

  const result = await validatePlayerForProductBot({
    productId,
    requirements,
  });

  try {
    await ctx.api.deleteMessage(ctx.chat!.id, loading.message_id);
  } catch {
    /* ignore */
  }

  if (!result.ok) {
    await ctx.reply(
      [
        `${EMOJI.cross} <b>That Player ID doesn't seem to work.</b>`,
        "",
        result.error,
      ].join("\n"),
      { parse_mode: "HTML", reply_markup: navRow() },
    );
    return;
  }

  const flow = ctx.session.flow;
  if (!flow) return;

  setFlow(ctx, {
    ...flow,
    step: "confirm-player",
    verifiedPlayer: result.player,
    requirements,
  });

  const lines = [
    `${EMOJI.check} <b>Player ID verified</b>`,
    "",
    `${EMOJI.box} <b>Package:</b> ${escapeHtml(flow.productName ?? "Product")} × ${flow.quantity ?? 1}`,
    `${EMOJI.profile} <b>Name:</b> ${result.player.name}`,
    `${EMOJI.tag} <b>ID:</b> <code>${result.player.id}</code>`,
    result.player.region
      ? `${EMOJI.geoPin} <b>Region:</b> ${result.player.region}`
      : null,
    "",
    `<b>Please confirm this is the correct account.</b>`,
  ]
    .filter(Boolean)
    .join("\n");

  await ctx.reply(lines, {
    parse_mode: "HTML",
    reply_markup: confirmPlayerKeyboard(),
  });
}

// ─────────────────────────────────────────────
// Top-up: confirm → create order → payment
// ─────────────────────────────────────────────

async function handleConfirm(ctx: BotContext) {
  const flow = ctx.session.flow;

  // 🔴 Bug fix #4: was "Category not found"
  if (!flow || (flow.step !== "confirm-player" && flow.step !== "confirm-terms")) {
    await ctx.answerCallbackQuery().catch(() => null);
    await safeEditOrSend(
      ctx,
      `${EMOJI.warning} <b>This session has expired. Please use /menu to start again.</b>`,
      navRow(),
    );
    return;
  }
  if (!flow.productId || !flow.requirements || !flow.verifiedPlayer) {
    await ctx.answerCallbackQuery().catch(() => null);
    return;
  }

  const user = ctx.state.user;
  if (!user) {
    await ctx.answerCallbackQuery().catch(() => null);
    return;
  }

  await ctx.answerCallbackQuery().catch(() => null);
  if (flow.step === "confirm-player") {
    setFlow(ctx, { ...flow, step: "confirm-terms" });
    await showCheckoutTerms(ctx);
    return;
  }

  // 🛡 Bug fix #5 (double-tap guard): flip the step BEFORE the async
  // create so a second tap sees step !== "confirm-player" and bails at
  // the guard above. This is the difference between one order and two.
  setFlow(ctx, { ...flow, step: "enter-receipt" });

  const created = await createAwaitingOrderBot({
    userId: user.id,
    productId: flow.productId,
    quantity: flow.quantity ?? 1,
    requirements: flow.requirements,
    playerName: flow.verifiedPlayer.name,
    playerRegion: flow.verifiedPlayer.region ?? undefined,
  });

  if (!created.ok) {
    // Roll back so the user can retry
    setFlow(ctx, { ...flow, step: "confirm-player" });
    await safeEditOrSend(
      ctx,
      `${EMOJI.warning} <b>${created.error}</b>`,
      navRow(),
    );
    return;
  }

  setFlow(ctx, {
    ...flow,
    step: "enter-receipt",
    pendingOrderId: created.orderId,
    pendingOrderReference: created.reference,
    pendingAmountEtb: created.totalAmountEtb,
  });



  const payText = [
    `<tg-emoji emoji-id="6217685925191750376">✅</tg-emoji> <b>SMITH TOP UP PAYMENT METHOD</b> <tg-emoji emoji-id="5981136177548235329">✔️</tg-emoji>`,
    "",
    `${EMOJI.box} <b>${escapeHtml(flow.productName ?? "Product")} × ${flow.quantity ?? 1}</b>`,
    `<b>Pay ${formatPrice(created.totalAmountEtb)} or more (extra is a tip) to:</b>`,
    "",
    `<tg-emoji emoji-id="5960523624472385611">🏦</tg-emoji> <b>E-birr kaffi</b> <tg-emoji emoji-id="5873204392429096339">⌨</tg-emoji> <code>${PAYMENTNUMBER}</code>`,
    `              <b>Name</b> <tg-emoji emoji-id="5873204392429096339">⌨</tg-emoji> Meki Mohammad`,
    "",
    `<tg-emoji emoji-id="5796401744292354501">🏦</tg-emoji> <b>E-birr coopy</b> <tg-emoji emoji-id="5873204392429096339">⌨</tg-emoji> <code>${PAYMENTNUMBER}</code>`,
    `              <b>Name</b> <tg-emoji emoji-id="5873204392429096339">⌨</tg-emoji> Smith esmael yared`,
    "",
    `<tg-emoji emoji-id="5796366529855494419">🏦</tg-emoji> <b>TELE BIRR</b> <tg-emoji emoji-id="5873204392429096339">⌨</tg-emoji> <code>${PAYMENTNUMBER}</code>`,
    `              <b>Name</b> <tg-emoji emoji-id="5873204392429096339">⌨</tg-emoji> meki mohammed`,
    "",
    `<tg-emoji emoji-id="5884047767512290267">📩</tg-emoji> <b>Send one of these:</b>`,
    `• The full Telebirr, ebirr kaffi, ebirr coopy SMS`,
    "",
    `<tg-emoji emoji-id="6255910249362885846">⚠️</tg-emoji> ክፍያውን እንደፈጸሙ ከ Telebirr (127) or Ebirr kaffi, Ebirr coppy የሚደርስዎትን የ SMS መልእክት ኮፒ(copy) ያደረጉትን ሙሉ መልእክት እዚህ በመላክ ትዕዛዝዎን ወዲያውኑ ይቀበሉ`,
    `<i>(This order will expire in 30 minutes)</i> <tg-emoji emoji-id="5456432998092133477">❗</tg-emoji>`,
    "",
    `• Only the transaction link from that SMS or Full SMS`,
    "",
    `<b>Only the Full message or TX url (link) from your real payment — not a sample.</b>`,
    "",
    `${EMOJI.file} <b>Order ref:</b> <code>${created.reference}</code>`,
  ].join("\n");

  const gifUrl = publicUrl("pay.gif");
  await safeEditOrSend(
    ctx,
    payText,
    paymentMethodKeyboard(flow.chosenPaymentMethod ?? null),
    gifUrl ? { type: "animation", url: gifUrl } : undefined,
  );
}

// ─────────────────────────────────────────────
// Receipt submission
// ─────────────────────────────────────────────

export async function showPaymentMethodPicker(ctx: BotContext, intro?: string) {
  const flow = ctx.session.flow;
  const lines = [
    `${EMOJI.money} <b>Choose your payment method</b>`,
    "",
    intro ?? "Pick the bank you'll pay from. You can also just paste your receipt — we detect the bank automatically from the receipt URL.",
    "",
    flow?.chosenPaymentMethod ? `${EMOJI.check} <b>Selected:</b> ${paymentMethodByKey(flow.chosenPaymentMethod)?.label ?? flow.chosenPaymentMethod}` : "",
  ].filter(Boolean).join("\n");
  await safeEditOrSend(ctx, lines, paymentMethodKeyboard(flow?.chosenPaymentMethod ?? null));
}

async function handleManualReceiptInput(ctx: BotContext, text: string) {
  const flow = ctx.session.flow;
  if (!flow?.pendingManualOrderId) return false;
  const user = ctx.state.user;
  if (!user) return false;
  const extracted = extractReceiptUrlFromInput(text.trim());
  if (!extracted) {
    await ctx.reply(`${EMOJI.warning} <b>Please send a Telebirr, COOPay Ebirr, or Kaafi Ebirr receipt URL, or a message containing its URL.</b>`, { parse_mode: "HTML" });
    return true;
  }
  const loading = await ctx.reply(`${EMOJI.clock} <b>Detected ${receiptProviderLabel(extracted.provider)}.</b> Verifying your payment…`, { parse_mode: "HTML" });
  const result = await submitManualReceiptBot({ userId: user.id, orderId: flow.pendingManualOrderId, receiptInput: text.trim(), chosenMethod: flow.chosenPaymentMethod });
  try { await ctx.api.deleteMessage(ctx.chat!.id, loading.message_id); } catch { /* ignore */ }
  if (result.ok) {
    resetFlow(ctx);
    await ctx.reply([
      `${EMOJI.check} <b>Manual order placed</b> ${EMOJI.party}`,
      "",
      `${EMOJI.file} <b>Reference:</b> <code>${result.reference}</code>`,
      `${EMOJI.sparkles} <b>Status:</b> Paid — we're preparing your order.`,
      "",
      `${EMOJI.bell} <b>You'll get a message here on every status update.</b>`,
    ].join("\n"), { parse_mode: "HTML", reply_markup: successKeyboard() });
    return true;
  }
  await ctx.reply([
    `${EMOJI.warning} <b>We couldn't verify that receipt</b>`, "", result.error, "",
    `${EMOJI.file} <b>Order ref:</b> <code>${flow.pendingManualOrderReference ?? ""}</code>`, "",
    `${EMOJI.info} <b>You can try again with the correct receipt, or contact support:</b>`, SUPPORTLINK,
  ].join("\n"), { parse_mode: "HTML", reply_markup: paymentMethodKeyboard(flow.chosenPaymentMethod ?? null) });
  return true;
}

async function handleReceiptInput(ctx: BotContext, text: string) {
  const flow = ctx.session.flow;
  if (!flow || flow.step !== "enter-receipt") return false;
  if (flow.pendingManualOrderId) return handleManualReceiptInput(ctx, text);
  if (!flow.pendingOrderId) return false;

  const user = ctx.state.user;
  if (!user) return false;

  const trimmed = text.trim();
  if (!trimmed) {
    await ctx.reply(
      `${EMOJI.warning} <b>Please paste a supported receipt URL or a message containing its URL.</b>`,
      { parse_mode: "HTML" },
    );
    return true;
  }

  const extracted = extractReceiptUrlFromInput(trimmed);
  if (!extracted) {
    await ctx.reply(
      `${EMOJI.warning} <b>Please send a <tg-emoji emoji-id='5960632377339285724'>💸</tg-emoji> Telebirr,<tg-emoji emoji-id='5960523624472385611'>💸</tg-emoji> COOPay Ebirr, or Kaafi Ebirr receipt URL, or a message containing its URL.</b>`,
      { parse_mode: "HTML" },
    );
    return true;
  }

  const loading = await ctx.reply(
    `${EMOJI.clock} <b>Detected ${receiptProviderLabel(extracted.provider)}.</b> Verifying your payment…`,
    { parse_mode: "HTML" },
  );

  const result = await submitReceiptForOrderBot({
    userId: user.id,
    orderId: flow.pendingOrderId,
    receiptInput: trimmed,
    chosenMethod: flow.chosenPaymentMethod,
  });

  try {
    await ctx.api.deleteMessage(ctx.chat!.id, loading.message_id);
  } catch {
    /* ignore */
  }

  if (result.ok) {
    resetFlow(ctx);

    const lines = [
      `${EMOJI.check} <b>Order placed successfully</b> ${EMOJI.party}`,
      "",
      `${EMOJI.file} <b>Reference:</b> <code>${result.reference}</code>`,
      `${EMOJI.sparkles} <b>Status:</b> ${humanStatus(result.orderStatus)}`,
    ];

    if (result.vouchers && result.vouchers.length > 0) {
      lines.push("", `${EMOJI.gift} <b>Your voucher code(s)</b>`);
      for (const v of result.vouchers) {
        lines.push(`<code>${v.code}</code>`);
        if (v.serialNumber) {
          lines.push(`   <b>SN:</b> <code>${v.serialNumber}</code>`);
        }
        if (v.expiryDate) {
          lines.push(
            `   <b>Expires:</b> ${new Date(v.expiryDate).toLocaleDateString()}`,
          );
        }
      }
    } else if (result.warning === "REVIEW") {
      lines.push(
        "",
        `${EMOJI.info} <b>Your payment was verified. Our team will process the order shortly.</b>`,
      );
    } else if (result.orderStatus === "PROCESSING") {
      lines.push(
        "",
        `<b>${result.vouchers === undefined ? "Your voucher code will be delivered to your Telegram chat shortly." : "You'll receive a notification when it's delivered."}</b>`,
      );
    } else {
      lines.push(
        "",
        `${EMOJI.bell} <b>You'll receive a notification when it's delivered.</b>`,
      );
    }

    await ctx.reply(lines.join("\n"), {
      parse_mode: "HTML",
      reply_markup: successKeyboard(),
    });
    return true;
  }

  // Retriable failure
  await ctx.reply(
    [
      `${EMOJI.warning} <b>We couldn't verify that receipt</b>`,
      "",
      result.error,
      "",
      `${EMOJI.file} <b>Order ref:</b> <code>${flow.pendingOrderReference}</code>`,
      "",
      `${EMOJI.info} <b>You can try again with the correct receipt, or contact support:</b>`,
      SUPPORTLINK,
    ].join("\n"),
    { parse_mode: "HTML", reply_markup: paymentMethodKeyboard(flow.chosenPaymentMethod ?? null) },
  );
  return true;
}

// ─────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────

export function registerBuy(bot: Bot<BotContext>) {
  bot.callbackQuery(/^buy:quantity:decrease:([0-9a-f-]{36})$/i, (ctx) => handleQuantityChange(ctx, -1, ctx.match[1]!));
  bot.callbackQuery(/^buy:quantity:increase:([0-9a-f-]{36})$/i, (ctx) => handleQuantityChange(ctx, 1, ctx.match[1]!));
  bot.callbackQuery(/^buy:quantity:confirm:([0-9a-f-]{36})$/i, (ctx) => handleQuantityConfirm(ctx, ctx.match[1]!));
  bot.callbackQuery("payment:guide", async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.reply(PAYMENT_GUIDE_TEXT);
  });
  bot.callbackQuery("buy:confirm", handleConfirm);
  bot.callbackQuery(/^paymethod:(.+)$/, async (ctx) => {
    const key = ctx.match[1]!;
    await ctx.answerCallbackQuery().catch(() => null);
    const flow = ctx.session.flow;
    if (!flow || !isPaymentMethodKey(key)) return;
    setFlow(ctx, { ...flow, chosenPaymentMethod: key, step: flow.step === "choose-payment-method" ? "enter-receipt" : flow.step });
    const label = paymentMethodByKey(key)?.label ?? key;
    await showPaymentMethodPicker(ctx, `${EMOJI.check} <b>${label} selected.</b> Now pay to the number in the payment instructions, then paste your receipt here. If the receipt is from a different bank, we'll detect it automatically and continue.`);
  });
  bot.callbackQuery("terms:accept", async (ctx) => {
    const flow = ctx.session.flow;
    await ctx.answerCallbackQuery().catch(() => null);
    if (!flow || flow.step !== "confirm-terms") { await safeEditOrSend(ctx, `${EMOJI.warning} <b>This session has expired.</b>`, navRow()); return; }
    if (flow.isManual) {
      const { createManualAfterTerms } = await import("./manual");
      await createManualAfterTerms(ctx);
      return;
    }
    const type = flow.productId ? await prisma.product.findUnique({ where: { id: flow.productId }, select: { productType: true } }) : null;
    if (type?.productType === "VOUCHER") { await createVoucherAfterTerms(ctx, flow); return; }
    await handleConfirm(ctx);
  });
  bot.callbackQuery("terms:cancel", async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => null);
    resetFlow(ctx);
    await safeEditOrSend(ctx, `${EMOJI.cross} <b>Checkout cancelled. No order was placed.</b>`, navRow());
  });

  bot.on("message:text", async (ctx, next) => {
    const text = ctx.message.text;
    if (!text) return next();

    const flow = ctx.session.flow;
    if (!flow) return next();

    if (flow.step === "enter-player-id") {
      const handled = await handlePlayerIdInput(ctx, text);
      if (handled) return;
    }
    if (flow.step === "enter-receipt" || flow.step === "choose-payment-method") {
      if (flow.step === "choose-payment-method") setFlow(ctx, { ...flow, step: "enter-receipt" });
      const handled = await handleReceiptInput(ctx, text);
      if (handled) return;
    }
    return next();
  });
}
