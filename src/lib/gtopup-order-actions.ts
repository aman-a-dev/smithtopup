import prisma from "@/lib/prisma";
import { randomUUID } from "node:crypto";
import { createGTopupFreeFireOrder } from "@/lib/gtopup-fulfillment";
import type { Prisma } from "@/generated/prisma/client";
import { notifyOrderStatusChange } from "@/lib/telegram";

export async function tryAutomaticFreeFireFallback(input: {
  orderId: string;
  orderItemId: string;
  previousShop2TopupOrderId: string;
  bigCategoryProviderId: number | null;
  categoryProviderId: number | null;
  providerItemId: number | null;
  playerId: string | null;
  quantity: number;
}) {
  const previous = await prisma.orderItem.findUnique({
    where: { id: input.orderItemId },
    select: { providerOrderId: true, providerResponse: true },
  });
  if (!previous || previous.providerOrderId !== input.previousShop2TopupOrderId) {
    return {
      ok: false as const,
      result: { ok: false as const, error: "The order changed before fallback could start.", uncertain: false },
    };
  }
  const attemptId = randomUUID();
  const claimed = await prisma.orderItem.updateMany({
    where: { id: input.orderItemId, providerOrderId: input.previousShop2TopupOrderId },
    data: {
      providerOrderId: attemptId,
      providerResponse: {
        provider: "gtopup",
        attemptId,
        adminAttempt: { state: "creating", startedAt: new Date().toISOString() },
        previousAttempt: previous.providerResponse ?? null,
      } as Prisma.InputJsonValue,
    },
  });
  if (claimed.count !== 1) {
    return {
      ok: false as const,
      result: { ok: false as const, error: "The order changed before fallback could start.", uncertain: false },
    };
  }

  const result = await createGTopupFreeFireOrder(input);
  if (!result.ok) return { ok: false as const, result };

  const providerOrder = result.response;
  const nextOrderStatus = providerOrder.status === "completed"
    ? "COMPLETED" as const
    : providerOrder.status === "failed"
      ? "MANUAL_REVIEW" as const
      : "PROCESSING" as const;
  const nextProviderStatus = providerOrder.status === "completed"
    ? "COMPLETED" as const
    : providerOrder.status === "pending"
      ? "PENDING" as const
      : null;

  const providerResponse = {
    provider: "gtopup",
    gtopupOrderId: providerOrder.orderId,
    packageId: result.packageId,
    packageName: result.packageName,
    gtopup: providerOrder,
    fallbackFromShop2Topup: {
      orderId: input.previousShop2TopupOrderId,
      code: "OUT_OF_STOCK",
      at: new Date().toISOString(),
    },
  } as unknown as Prisma.InputJsonValue;

  try {
    await prisma.$transaction([
      prisma.orderItem.update({
        where: { id: input.orderItemId },
        data: {
          providerOrderId: providerOrder.orderId,
          providerStatus: nextProviderStatus,
          providerResponse,
        },
      }),
      prisma.order.update({
        where: { id: input.orderId },
        data: { status: nextOrderStatus },
      }),
    ]);
  } catch (error) {
    console.error("[gtopup-fallback] provider accepted order but persistence failed", {
      orderId: input.orderId,
      attemptId,
      error,
    });
    return {
      ok: false as const,
      result: {
        ok: false as const,
        error: "The provider may have accepted the order, but its response could not be saved. Reconcile it before retrying.",
        uncertain: true,
      },
    };
  }
  await notifyOrderStatusChange(input.orderId, nextOrderStatus, "PAID");

  return {
    ok: true as const,
    status: providerOrder.status,
    orderStatus: nextOrderStatus,
    providerOrderId: providerOrder.orderId,
  };
}
