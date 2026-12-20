import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { refundedReceiptIdentifier } from "@/lib/receipt-redaction";
import { Prisma } from "@/generated/prisma/client";
import { bot } from "@/bot/bot";
import { EMOJI } from "@/bot/emoji";
import prisma from "@/lib/prisma";

export const runtime = "nodejs";
export const maxDuration = 10;

const allowedEvents = new Set([
  "order.completed",
  "order.refunded",
  "webhook.test",
]);

type Shop2TopupWebhook = {
  event: string;
  timestamp?: string;
  data?: {
    order_id?: string;
    status?: "pending" | "completed" | "refunded" | "partial";
    player_id?: string | null;
    player_name?: string | null;
    charged_amount?: string;
    vouchers?: Array<{
      code: string;
      serial_number?: string | null;
      expiry_date?: string | null;
    }>;
    sub_transaction_summary?: Record<string, number>;
  };
};

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

function validPayload(value: unknown): value is Shop2TopupWebhook {
  if (!value || typeof value !== "object") return false;
  const payload = value as Record<string, unknown>;
  if (typeof payload.event !== "string" || !allowedEvents.has(payload.event)) {
    return false;
  }
  if (payload.event === "webhook.test") return true;
  if (!payload.data || typeof payload.data !== "object") return false;
  const data = payload.data as Record<string, unknown>;
  return (
    typeof data.order_id === "string" &&
    typeof data.status === "string" &&
    ["pending", "completed", "refunded", "partial"].includes(data.status)
  );
}

function toProviderStatus(status: NonNullable<Shop2TopupWebhook["data"]>["status"]) {
  switch (status) {
    case "completed": return "COMPLETED" as const;
    case "refunded": return "REFUNDED" as const;
    case "partial": return "PARTIAL" as const;
    case "pending": return "PENDING" as const;
    default: return undefined;
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>]/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
  })[char]!);
}

export async function POST(request: Request): Promise<Response> {
  const headerEvent = request.headers.get("x-shop2topup-event");

  // 1. Handle the URL validation test FIRST.
  // The provider sends an unsigned POST request to verify the URL.
  // We must return a 2xx immediately without checking secrets or signatures.
  if (headerEvent === "webhook.test") {
    return json({ received: true, message: "Webhook URL validated successfully" });
  }

  // 2. Normal webhook processing (order.completed, order.refunded)
  const secret = process.env.SHOP2TOPUP_WEBHOOK_SECRET;
  if (!secret) {
    console.error("[shop webhook] SHOP2TOPUP_WEBHOOK_SECRET is not configured");
    return json({ error: "Webhook is not configured" }, 503);
  }

  // Verify the exact bytes received. Do not parse and re-serialize before HMAC.
  const rawBody = Buffer.from(await request.arrayBuffer());
  const signature = request.headers.get("x-shop2topup-signature") ?? "";
  const expected = `sha256=${createHmac("sha256", secret).update(rawBody).digest("hex")}`;
  const expectedBytes = Buffer.from(expected, "utf8");
  const signatureBytes = Buffer.from(signature, "utf8");

  if (
    expectedBytes.length !== signatureBytes.length ||
    !timingSafeEqual(expectedBytes, signatureBytes)
  ) {
    return json({ error: "Invalid signature" }, 401);
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody.toString("utf8"));
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  if (!validPayload(payload)) return json({ error: "Invalid webhook payload" }, 400);

  if (headerEvent !== payload.event) {
    return json({ error: "Event header does not match payload" }, 400);
  }

  const dedupeKey = createHash("sha256").update(rawBody).digest("hex");
  const providerOrderId = payload.data?.order_id ?? null;

  try {
    const result = await prisma.$transaction(async (tx) => {
      // Store valid callbacks first. The unique raw-body hash makes replays no-ops.
      try {
        await tx.webhookEvent.create({
          data: {
            eventType: payload.event,
            providerOrderId,
            signatureValid: true,
            dedupeKey,
            payload: payload as Prisma.InputJsonValue,
          },
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        ) {
          return { duplicate: true as const, chatId: null, message: null };
        }
        throw error;
      }

      const data = payload.data!;
      const item = await tx.orderItem.findUnique({
        where: { providerOrderId: data.order_id! },
        include: {
          order: { include: { user: { select: { telegramId: true } } } },
          product: { select: { productType: true } },
        },
      });

      // Keep the callback for diagnosis/reconciliation even if no local match exists.
      if (!item) {
        await tx.webhookEvent.update({
          where: { dedupeKey },
          data: { processed: true, processedAt: new Date() },
        });
        return { duplicate: false as const, chatId: null, message: null };
      }

      const providerStatus = toProviderStatus(data.status);
      if (!providerStatus) throw new Error("Unsupported provider status");

      await tx.orderItem.update({
        where: { id: item.id },
        data: {
          providerStatus,
          lastPolledAt: new Date(),
          providerResponse: payload as Prisma.InputJsonValue,
          ...(typeof data.player_name === "string" ? { playerName: data.player_name } : {}),
        },
      });

      if (item.product.productType === "VOUCHER" && data.vouchers?.length) {
        await tx.voucherCode.createMany({
          data: data.vouchers.map((voucher) => ({
            orderItemId: item.id,
            code: voucher.code,
            serialNumber: voucher.serial_number ?? null,
            expiryDate: voucher.expiry_date ? new Date(voucher.expiry_date) : null,
          })),
          skipDuplicates: true,
        });
      }

      const siblingItems = await tx.orderItem.findMany({
        where: { orderId: item.orderId },
        select: { id: true, providerStatus: true },
      });
      const statuses = siblingItems.map((sibling) =>
        sibling.id === item.id ? providerStatus : sibling.providerStatus,
      );

      let orderStatus: "PROCESSING" | "COMPLETED" | "REFUNDED" | "PARTIALLY_REFUNDED";
      if (statuses.every((status) => status === "COMPLETED")) {
        orderStatus = "COMPLETED";
      } else if (statuses.every((status) => status === "REFUNDED")) {
        orderStatus = "REFUNDED";
      } else if (statuses.some((status) => status === "PARTIAL" || status === "REFUNDED")) {
        orderStatus = "PARTIALLY_REFUNDED";
      } else {
        orderStatus = "PROCESSING";
      }

      const updatedOrder = await tx.order.update({
        where: { id: item.orderId },
        data: { status: orderStatus },
        select: { reference: true, status: true },
      });
      if (orderStatus === "REFUNDED") {
        const payment = await tx.payment.findUnique({ where: { orderId: item.orderId }, select: { id: true, receiptReference: true } });
        if (payment) await tx.payment.update({
          where: { id: payment.id },
          data: { receiptReference: refundedReceiptIdentifier(payment.id, payment.receiptReference), providerRaw: Prisma.DbNull },
        });
      }

      await tx.webhookEvent.update({
        where: { dedupeKey },
        data: { processed: true, processedAt: new Date() },
      });

      let message: string | null = null;
      if (orderStatus === "COMPLETED") {
        message = `${EMOJI.check} <b>Order completed</b>\nOrder: <code>${escapeHtml(updatedOrder.reference)}</code>`;
        if (data.vouchers?.length) {
          const codes = data.vouchers.map((voucher) =>
            `<code>${escapeHtml(voucher.code)}</code>`,
          ).join("\n");
          message += `\n\nYour voucher code(s):\n${codes}`;
        }
      } else if (orderStatus === "REFUNDED" || orderStatus === "PARTIALLY_REFUNDED") {
        message = `${EMOJI.money} <b>Order ${orderStatus === "REFUNDED" ? "refunded" : "partially refunded"}</b>\nOrder: <code>${escapeHtml(updatedOrder.reference)}</code>`;
      }

      return {
        duplicate: false as const,
        chatId: item.order.user.telegramId,
        message,
      };
    });

    if (!result.duplicate && result.chatId && result.message && bot) {
      try {
        await bot.api.sendMessage(result.chatId, result.message, { parse_mode: "HTML" });
      } catch (error) {
        // Never fail the provider callback because Telegram is temporarily unavailable.
        console.error("[shop webhook] Telegram notification failed:", error);
      }
    }

    return json({ received: true, duplicate: result.duplicate });
  } catch (error) {
    console.error("[shop webhook] processing failed:", error);
    // Provider documents one delivery attempt only. Log and reconcile through the
    // existing status-polling/reconciliation process if this returns 500.
    return json({ error: "Webhook processing failed" }, 500);
  }
}

export async function GET(): Promise<Response> {
  return json({ endpoint: "Shop2Topup webhook", method: "POST" });
}