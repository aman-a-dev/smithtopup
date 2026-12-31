import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { GTopupClient } from "@/lib/gtopup";
import { getGTopupOrderId } from "@/lib/gtopup-fulfillment";
import { notifyOrderStatusChange } from "@/lib/telegram";
import type { Prisma } from "@/generated/prisma/client";

export const runtime = "nodejs";
export const maxDuration = 60;

function isAuthorized(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  return request.headers.get("authorization") === `Bearer ${secret}`;
}

function withPollMetadata(previous: unknown, next: unknown, error?: string): Prisma.InputJsonValue {
  const previousRecord = previous && typeof previous === "object" && !Array.isArray(previous)
    ? previous as Record<string, unknown>
    : {};
  return {
    ...previousRecord,
    gtopup: next,
    ...(error ? { lastCheckError: error } : { lastCheckError: null }),
    lastCheckedAt: new Date().toISOString(),
  } as Prisma.InputJsonValue;
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const now = new Date();
  const expiredBefore = new Date(now.getTime() - 30 * 60_000);
  const pollBefore = new Date(now.getTime() - 4 * 60_000);
  const [expiredOrders, expiredManualOrders] = await prisma.$transaction([
    prisma.order.deleteMany({
      where: {
        status: "AWAITING_PAYMENT",
        createdAt: { lt: expiredBefore },
        OR: [
          { payment: { is: null } },
          { payment: { is: { status: { not: "VERIFIED" } } } },
        ],
      },
    }),
    prisma.manualOrder.deleteMany({
      where: {
        status: "AWAITING_PAYMENT",
        createdAt: { lt: expiredBefore },
        OR: [
          { payment: { is: null } },
          { payment: { is: { status: { not: "VERIFIED" } } } },
        ],
      },
    }),
  ]);

  const apiKey = process.env.GTOPUP_API_KEY?.trim();
  let polled = 0;
  let completed = 0;
  let failed = 0;
  let pollErrors = 0;
  if (apiKey) {
    const candidates = await prisma.orderItem.findMany({
      where: {
        providerStatus: "PENDING",
        providerResponse: { path: ["provider"], equals: "gtopup" },
        OR: [{ lastPolledAt: null }, { lastPolledAt: { lt: pollBefore } }],
      },
      orderBy: { lastPolledAt: "asc" },
      take: 4,
      include: { order: { select: { id: true, status: true } } },
    });
    const pendingGTopup = candidates
      .map((item) => ({ item, orderId: getGTopupOrderId(item.providerResponse) }))
      .filter((entry): entry is { item: typeof candidates[number]; orderId: string } => entry.orderId !== null);
    const client = new GTopupClient({ apiKey, timeoutMs: 8_000 });

    for (const { item, orderId } of pendingGTopup) {
      const claimed = await prisma.orderItem.updateMany({
        where: { id: item.id, providerStatus: "PENDING", lastPolledAt: item.lastPolledAt },
        data: { lastPolledAt: now },
      });
      if (claimed.count !== 1) continue;
      polled += 1;
      try {
        const result = await client.checkOrder(orderId);
        const providerOrder = result.order;
        const providerResponse = withPollMetadata(item.providerResponse, providerOrder);
        const providerStatus = providerOrder.status;
        if (providerStatus === "pending") {
          await prisma.orderItem.updateMany({
            where: { id: item.id, providerStatus: "PENDING", lastPolledAt: now },
            data: { providerResponse, lastPolledAt: now },
          });
          continue;
        }

        const orderStatus = providerStatus === "completed" ? "COMPLETED" as const : "MANUAL_REVIEW" as const;
        const transitioned = await prisma.$transaction(async (tx) => {
          const updated = await tx.orderItem.updateMany({
            where: { id: item.id, providerStatus: "PENDING", lastPolledAt: now },
            data: {
              providerStatus: providerStatus === "completed" ? "COMPLETED" : null,
              providerResponse,
              lastPolledAt: now,
            },
          });
          if (updated.count !== 1) return false;
          await tx.order.update({ where: { id: item.orderId }, data: { status: orderStatus } });
          return true;
        });
        if (!transitioned) continue;
        await notifyOrderStatusChange(item.orderId, orderStatus, item.order.status);
        if (providerStatus === "completed") completed += 1;
        else failed += 1;
      } catch (error) {
        pollErrors += 1;
        await prisma.orderItem.updateMany({
          where: { id: item.id, providerStatus: "PENDING", lastPolledAt: now },
          data: {
            providerResponse: withPollMetadata(
              item.providerResponse,
              (item.providerResponse as Record<string, unknown> | null)?.gtopup ?? null,
              error instanceof Error ? error.message : "Status check failed.",
            ),
            lastPolledAt: now,
          },
        });
      }
    }
  }

  return NextResponse.json({
    ok: true,
    deleted: { ordinaryOrders: expiredOrders.count, manualOrders: expiredManualOrders.count },
    gtopup: { polled, completed, failed, pollErrors, configured: Boolean(apiKey) },
  });
}
