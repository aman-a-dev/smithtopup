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
import { sendAssetAnimation, sendAssetPhoto } from "../assets";
import {
  validatePlayerForProductBot,
  getProductRequirementsBot,
  createAwaitingOrderBot,
  submitReceiptForOrderBot,
} from "@/actions/bot";

// ── Entry point ────────────────────────────────────────────────────────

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
    await ctx.reply("⚠️ This product is no longer available.");
    return;
  }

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
    await ctx.reply("⚠️ This product cannot be purchased right now.");
    return;
  }

  setFlow(ctx, {
    step: "enter-player-id",
    // breadcrumb — used by nav:back
    bigCategoryId: product.category.bigCategory.id,
    bigCategoryName: product.category.bigCategory.name,
    categoryId: product.categoryId,
    categoryName: product.category.name,
    productPage: opts.productPage ?? 1,
    // product info
    productId: product.id,
    productName: product.name,
    // form state
    requirementFields: flowFields,
    requirements: {},
    currentFieldIndex: 0,
    quantity: 1,
  });

  await askForField(ctx, 0, product.name, Number(product.sellPriceEtb));
}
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

  // Send id.png as a hint only on the first field (player ID)
  const caption = [
    `🚚 <b>Enter delivery details</b>`,
    "",
    `📦 Package: ${productName}`,
    `💰 Price: ${formatPrice(priceEtb)}`,
    "",
    `Please enter <b>${field.label}</b>.`,
  ].join("\n");

  if (index === 0) {
    const sent = await sendAssetPhoto(ctx, "id.png", caption, {
      parse_mode: "HTML",
      reply_markup: navRow(),
    });
    if (!sent) {
      await ctx.reply(caption, {
        parse_mode: "HTML",
        reply_markup: navRow(),
      });
    }
  } else {
    await ctx.reply(caption, {
      parse_mode: "HTML",
      reply_markup: navRow(),
    });
  }
}

// ── Text handler (only fires when step === enter-player-id) ────────────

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

  if (field.kind === "single_select" && field.options?.length && !field.options.includes(value)) {
    await ctx.reply(`⚠️ Please choose one of: ${field.options.join(", ")}`);
    return true;
  }

  const requirements = { ...(flow.requirements ?? {}), [field.name]: value };
  const nextIndex = idx + 1;

  if (nextIndex < flow.requirementFields.length) {
    setFlow(ctx, { ...flow, requirements, currentFieldIndex: nextIndex });
    const product = await prisma.product.findUnique({ where: { id: flow.productId! } });
    await askForField(ctx, nextIndex, flow.productName ?? "Product", Number(product?.sellPriceEtb ?? 0));
    return true;
  }

  // All fields captured — verify player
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
      [
        "❌ <b>That Player ID doesn't seem to work.</b>",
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
    "✅ <b>Player ID verified</b>",
    "",
    `🆔 Name: <b>${result.player.name}</b>`,
    `🔢 ID: <code>${result.player.id}</code>`,
    result.player.region ? `🌍 Region: ${result.player.region}` : null,
    "",
    "Please confirm this is the correct account.",
  ].filter(Boolean).join("\n");

  await ctx.reply(lines, {
    parse_mode: "HTML",
    reply_markup: confirmPlayerKeyboard(),
  });
}

// ── Confirm → create order + show payment instructions ────────────────

async function handleConfirm(ctx: BotContext) {
  const flow = ctx.session.flow;
  if (!flow || flow.step !== "confirm-player") {
    await ctx.reply("⚠️ Nothing to confirm. Start from /menu.");
    return;
  }
  if (!flow.productId || !flow.requirements || !flow.verifiedPlayer) return;

  const user = ctx.state.user;
  if (!user) return;

  await ctx.answerCallbackQuery();

  const loading = await ctx.reply("⏳ Creating your order…");

  const created = await createAwaitingOrderBot({
    userId: user.id,
    productId: flow.productId,
    quantity: flow.quantity ?? 1,
    requirements: flow.requirements,
    playerName: flow.verifiedPlayer.name,
    playerRegion: flow.verifiedPlayer.region ?? undefined,
  });

  try {
    await ctx.api.deleteMessage(ctx.chat!.id, loading.message_id);
  } catch {
    /* ignore */
  }

  if (!created.ok) {
    await ctx.reply(`⚠️ ${created.error}`, { reply_markup: navRow() });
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

  const sent = await sendAssetAnimation(ctx, "payment.gif", payText, {
    parse_mode: "HTML",
    reply_markup: paymentKeyboard(),
  });
  if (!sent) {
    await ctx.reply(payText, {
      parse_mode: "HTML",
      reply_markup: paymentKeyboard(),
    });
  }
}

// ── Receipt submission ─────────────────────────────────────────────────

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

  if (result.ok) {
    resetFlow(ctx);
    await ctx.reply(
      [
        "✅ <b>Order placed successfully</b>",
        "",
        `🧾 Reference: <code>${result.reference}</code>`,
        `📊 Status: ${humanStatus(result.orderStatus)}`,
        "",
        result.warning === "REVIEW"
          ? "Your payment was verified. Our team will process the top-up shortly."
          : "You'll receive a notification when it's delivered.",
      ].join("\n"),
      { parse_mode: "HTML", reply_markup: successKeyboard() },
    );
    return true;
  }

  // Failure paths
  if (result.code === "MANUAL_REVIEW") {
    resetFlow(ctx);
    await ctx.reply(
      [
        "🕓 <b>Payment under review</b>",
        "",
        result.error,
        "",
        `🧾 Reference: <code>${flow.pendingOrderReference}</code>`,
        "",
        `If it takes too long, contact support: ${SUPPORTLINK}`,
      ].join("\n"),
      { parse_mode: "HTML", reply_markup: failureKeyboard() },
    );
    return true;
  }

  if (result.code === "DUPLICATE_RECEIPT") {
    // keep flow so user can retry with a different receipt
    await ctx.reply(
      `⚠️ ${result.error}\n\nPlease send a different receipt for this order.`,
      { reply_markup: paymentKeyboard() },
    );
    return true;
  }

  // Definite failure → order marked FAILED, flow reset
  resetFlow(ctx);
  await ctx.reply(
    [
      "❌ <b>Payment could not be verified</b>",
      "",
      result.error,
      "",
      `🧾 Reference: <code>${flow.pendingOrderReference}</code>`,
      "",
      `If you believe this is wrong, contact ${SUPPORTLINK}`,
    ].join("\n"),
    { parse_mode: "HTML", reply_markup: failureKeyboard() },
  );
  return true;
}

// ── Public API ─────────────────────────────────────────────────────────

export function registerBuy(bot: Bot<BotContext>) {
  bot.callbackQuery("buy:confirm", handleConfirm);

  // Single text handler that dispatches based on flow.step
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