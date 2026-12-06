import type { Bot } from "grammy";
import prisma from "@/lib/prisma";
import { formatPrice } from "@/lib/utils";
import {
  PAYMENTNAME,
  PAYMENTNUMBER,
  SUPPORTLINK,
} from "@/lib/constants";
import type { BotContext, FlowField } from "../context";
import {
  confirmPlayerKeyboard,
  paymentKeyboard,
  successKeyboard,
  failureKeyboard,
  navRow,
} from "../keyboards";
import { resetFlow, setFlow } from "../session";
import { publicUrl } from "../assets";
import { safeEditOrSend } from "../helpers/render";
import {
  validatePlayerForProductBot,
  getProductRequirementsBot,
  createAwaitingOrderBot,
  submitReceiptForOrderBot,
} from "@/actions/bot";

// ─────────────────────────────────────────────
// Entry
// ─────────────────────────────────────────────

export async function startBuyFlow(
  ctx: BotContext,
  productId: string,
  opts: { productPage?: number } = {},
) {
  const product = await prisma.product.findFirst({
    where: { id: productId, isActive: true, inStock: true },
    include: { category: { include: { bigCategory: true } } },
  });

  if (!product) {
    await safeEditOrSend(ctx, "⚠️ This product is no longer available.", navRow());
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

  if (flowFields.length === 0) {
    await safeEditOrSend(
      ctx,
      "⚠️ This product cannot be purchased right now.",
      navRow(),
    );
    return;
  }

  setFlow(ctx, {
    step: "enter-player-id",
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
    quantity: 1,
  });

  await askForField(ctx, 0, product.name, Number(product.sellPriceEtb));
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
    category: {
      name: string;
      bigCategory: { id: string; name: string };
    };
  },
  opts: { productPage?: number },
) {
  const user = ctx.state.user;
  if (!user) {
    await safeEditOrSend(ctx, "⚠️ Couldn't load your account. Try /start.", navRow());
    return;
  }

  // Create the order immediately — no player verification.
  const created = await createAwaitingOrderBot({
    userId: user.id,
    productId: product.id,
    quantity: 1,
    requirements: {},
  });

  if (!created.ok) {
    await safeEditOrSend(ctx, `⚠️ ${created.error}`, navRow());
    return;
  }

  setFlow(ctx, {
    step: "enter-receipt",
    bigCategoryId: product.category.bigCategory.id,
    bigCategoryName: product.category.bigCategory.name,
    categoryId: product.categoryId,
    categoryName: product.category.name,
    productPage: opts.productPage ?? 1,
    productId: product.id,
    productName: product.name,
    quantity: 1,
    requirements: {},
    pendingOrderId: created.orderId,
    pendingOrderReference: created.reference,
    pendingAmountEtb: created.totalAmountEtb,
  });

  const payText = [
    "💳 <b>Complete payment</b>",
    "",
    `You're buying <b>1× ${product.name}</b> — a digital voucher.`,
    "",
    `Please pay <b>${formatPrice(created.totalAmountEtb)}</b> to:`,
    `📱 <code>${PAYMENTNUMBER}</code> — ${PAYMENTNAME}`,
    "",
    "Steps:",
    "a. Open Telebirr",
    "b. Send the exact amount to the number above",
    "c. Reply here with your receipt URL or reference number",
    "",
    `🧾 Order ref: <code>${created.reference}</code>`,
    "",
    "You'll receive your voucher code as soon as payment is verified.",
  ].join("\n");

  const gifUrl = publicUrl("payment.gif");
  await safeEditOrSend(
    ctx,
    payText,
    paymentKeyboard(),
    gifUrl ? { type: "animation", url: gifUrl } : undefined,
  );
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
    `🚚 <b>Enter delivery details</b>`,
    "",
    `📦 Package: ${productName}`,
    `💰 Price: ${formatPrice(priceEtb)}`,
    "",
    `Please enter <b>${field.label}</b>.`,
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
    await ctx.reply(`⚠️ Please enter a value for ${field.label}.`);
    return true;
  }

  if (field.kind === "number" && !/^\d+$/.test(value)) {
    await ctx.reply(`⚠️ ${field.label} must contain digits only. Try again.`);
    return true;
  }

  if (
    field.kind === "single_select" &&
    field.options?.length &&
    !field.options.includes(value)
  ) {
    await ctx.reply(`⚠️ Please choose one of: ${field.options.join(", ")}`);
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
  const loading = await ctx.reply("⏳ Verifying your player ID…");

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
      ["❌ <b>That Player ID doesn't seem to work.</b>", "", result.error].join(
        "\n",
      ),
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
    "✅ <b>Player ID verified</b>",
    "",
    `🆔 Name: <b>${result.player.name}</b>`,
    `🔢 ID: <code>${result.player.id}</code>`,
    result.player.region ? `🌍 Region: ${result.player.region}` : null,
    "",
    "Please confirm this is the correct account.",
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
  if (!flow || flow.step !== "confirm-player") {
    await ctx.answerCallbackQuery().catch(() => null);
    await safeEditOrSend(
      ctx,
      "⚠️ Nothing to confirm. Start from /menu.",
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

  // Ack the callback FIRST (3s Telegram timeout) then do the work.
  await ctx.answerCallbackQuery().catch(() => null);

  const created = await createAwaitingOrderBot({
    userId: user.id,
    productId: flow.productId,
    quantity: flow.quantity ?? 1,
    requirements: flow.requirements,
    playerName: flow.verifiedPlayer.name,
    playerRegion: flow.verifiedPlayer.region ?? undefined,
  });

  if (!created.ok) {
    await safeEditOrSend(ctx, `⚠️ ${created.error}`, navRow());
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
    "💳 <b>Complete payment</b>",
    "",
    `Please pay <b>${formatPrice(created.totalAmountEtb)}</b> to:`,
    `📱 <code>${PAYMENTNUMBER}</code> — ${PAYMENTNAME}`,
    "",
    "Steps:",
    "a. Open Telebirr",
    "b. Send the exact amount to the number above",
    "c. Reply here with your receipt URL or reference number",
    "",
    `🧾 Order ref: <code>${created.reference}</code>`,
    "",
    "Supported: full URL (https://transactioninfo.ethiotelecom.et/receipt/…) or the 8–14 character transaction number.",
  ].join("\n");

  const gifUrl = publicUrl("payment.gif");
  await safeEditOrSend(
    ctx,
    payText,
    paymentKeyboard(),
    gifUrl ? { type: "animation", url: gifUrl } : undefined,
  );
}

// ─────────────────────────────────────────────
// Receipt submission
// ─────────────────────────────────────────────

async function handleReceiptInput(ctx: BotContext, text: string) {
  const flow = ctx.session.flow;
  if (!flow || flow.step !== "enter-receipt") return false;
  if (!flow.pendingOrderId) return false;

  const user = ctx.state.user;
  if (!user) return false;

  const trimmed = text.trim();
  if (!trimmed) {
    await ctx.reply("⚠️ Please paste a receipt URL or reference.");
    return true;
  }

  const loading = await ctx.reply("⏳ Verifying your payment…");

  const result = await submitReceiptForOrderBot({
    userId: user.id,
    orderId: flow.pendingOrderId,
    receiptInput: trimmed,
  });

  try {
    await ctx.api.deleteMessage(ctx.chat!.id, loading.message_id);
  } catch {
    /* ignore */
  }

  // ── Success (including review) ──
  if (result.ok) {
    resetFlow(ctx);

    const lines = [
      "✅ <b>Order placed successfully</b>",
      "",
      `🧾 Reference: <code>${result.reference}</code>`,
      `📊 Status: ${humanStatus(result.orderStatus)}`,
    ];

    if (result.vouchers && result.vouchers.length > 0) {
      lines.push("", "🎟 <b>Your voucher code(s)</b>");
      for (const v of result.vouchers) {
        lines.push(`<code>${v.code}</code>`);
        if (v.serialNumber) lines.push(`   SN: <code>${v.serialNumber}</code>`);
        if (v.expiryDate) {
          lines.push(
            `   Expires: ${new Date(v.expiryDate).toLocaleDateString()}`,
          );
        }
      }
    } else if (result.warning === "REVIEW") {
      lines.push(
        "",
        "Your payment was verified. Our team will process the order shortly.",
      );
    } else if (result.orderStatus === "PROCESSING") {
      lines.push(
        "",
        result.vouchers === undefined
          ? "Your voucher code will be delivered to your Telegram chat shortly."
          : "You'll receive a notification when it's delivered.",
      );
    } else {
      lines.push("", "You'll receive a notification when it's delivered.");
    }

    await ctx.reply(lines.join("\n"), {
      parse_mode: "HTML",
      reply_markup: successKeyboard(),
    });
    return true;
  }

  // ── Retriable failure — keep the flow so user can retry ──
  await ctx.reply(
    [
      "⚠️ <b>We couldn't verify that receipt</b>",
      "",
      result.error,
      "",
      `🧾 Order ref: <code>${flow.pendingOrderReference}</code>`,
      "",
      "You can try again with the correct receipt, or contact support:",
      SUPPORTLINK,
    ].join("\n"),
    { parse_mode: "HTML", reply_markup: paymentKeyboard() },
  );
  return true;
}

// ─────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────

export function registerBuy(bot: Bot<BotContext>) {
  bot.callbackQuery("buy:confirm", handleConfirm);

  bot.on("message:text", async (ctx, next) => {
    const text = ctx.message.text;
    if (!text) return next();

    const flow = ctx.session.flow;
    if (!flow) return next();

    if (flow.step === "enter-player-id") {
      const handled = await handlePlayerIdInput(ctx, text);
      if (handled) return;
    }
    if (flow.step === "enter-receipt") {
      const handled = await handleReceiptInput(ctx, text);
      if (handled) return;
    }
    return next();
  });
}

function humanStatus(status: string): string {
  return status
    .toLowerCase()
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}