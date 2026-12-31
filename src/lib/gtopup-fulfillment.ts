import {
  GTopupApiError,
  GTopupClient,
  GTopupNetworkError,
  type GTopupCreateOrderResponse,
} from "@/lib/gtopup";

export const GTOPUP_FREE_FIRE_PRODUCT_MAP = {
  28: { name: "100 + 10 Diamonds", gtopupId: 16 },
  29: { name: "210 + 21 Diamonds", gtopupId: 17 },
  30: { name: "530 + 53 Diamonds", gtopupId: 18 },
  31: { name: "1080 + 108 Diamonds", gtopupId: 19 },
  32: { name: "2200 + 220 Diamonds", gtopupId: 20 },
  4048: { name: "Booyah Pass", gtopupId: 15 },
  4049: { name: "Weekly Membership", gtopupId: 13 },
  4050: { name: "Monthly Membership", gtopupId: 14 },
  4051: { name: "Level Up Package - Level 6", gtopupId: null },
  4052: { name: "Level Up Package - Level 10", gtopupId: null },
  4053: { name: "Level Up Package - Level 15", gtopupId: null },
  4054: { name: "Level Up Package - Level 20", gtopupId: null },
  4055: { name: "Level Up Package - Level 25", gtopupId: null },
  4056: { name: "Level Up Package - Level 30", gtopupId: null },
  5500: { name: "100 Diamonds", gtopupId: 6 },
  5501: { name: "210 Diamonds", gtopupId: 7 },
  5502: { name: "310 Diamonds", gtopupId: 8 },
  5503: { name: "520 Diamonds", gtopupId: 9 },
  5504: { name: "1060 Diamonds", gtopupId: 10 },
  5505: { name: "2180 Diamonds", gtopupId: 11 },
  5506: { name: "5600 Diamonds", gtopupId: 12 },
} as const;

export type GTopupMappedProductId = keyof typeof GTOPUP_FREE_FIRE_PRODUCT_MAP;

export function getGTopupMapping(providerItemId: number | null | undefined) {
  if (providerItemId == null || !(providerItemId in GTOPUP_FREE_FIRE_PRODUCT_MAP)) {
    return null;
  }
  return GTOPUP_FREE_FIRE_PRODUCT_MAP[providerItemId as GTopupMappedProductId];
}

export function isGTopupFreeFireEligible(input: {
  bigCategoryProviderId: number | null | undefined;
  categoryProviderId: number | null | undefined;
  providerItemId: number | null | undefined;
}): boolean {
  return input.bigCategoryProviderId === 2 &&
    input.categoryProviderId === 4 &&
    getGTopupMapping(input.providerItemId)?.gtopupId != null;
}

export type GTopupFallbackResult =
  | {
      ok: true;
      packageId: number;
      packageName: string;
      response: GTopupCreateOrderResponse;
    }
  | {
      ok: false;
      error: string;
      code?: string;
      uncertain: boolean;
    };

/**
 * Submit a single, mapped Free Fire top-up only after confirming the current
 * package list and account availability. GTOPUP has no documented create-order
 * idempotency key, so this function deliberately never retries the POST.
 */
export async function createGTopupFreeFireOrder(input: {
  bigCategoryProviderId: number | null | undefined;
  categoryProviderId: number | null | undefined;
  providerItemId: number | null | undefined;
  playerId: string | null | undefined;
  quantity: number;
}): Promise<GTopupFallbackResult> {
  if (!process.env.GTOPUP_API_KEY?.trim()) {
    return { ok: false, error: "GTopup is not configured.", uncertain: false };
  }
  if (!isGTopupFreeFireEligible(input)) {
    return { ok: false, error: "This product is not mapped for the Free Fire fallback.", uncertain: false };
  }
  if (input.quantity !== 1) {
    return { ok: false, error: "The fallback supports one package per order; this order needs manual review.", uncertain: false };
  }
  const playerId = input.playerId?.trim();
  if (!playerId) {
    return { ok: false, error: "The order has no player ID for the fallback.", uncertain: false };
  }

  const mapping = getGTopupMapping(input.providerItemId);
  if (!mapping?.gtopupId) {
    return { ok: false, error: "No alternate package is mapped for this product.", uncertain: false };
  }

  const client = new GTopupClient({ apiKey: process.env.GTOPUP_API_KEY.trim() });
  let packageResponse;
  let balance;
  try {
    [packageResponse, balance] = await Promise.all([
      client.getPackages(),
      client.getBalance(),
    ]);
  } catch (error) {
    if (error instanceof GTopupApiError) {
      return { ok: false, error: error.message, code: `HTTP_${error.status}`, uncertain: false };
    }
    if (error instanceof GTopupNetworkError) {
      return { ok: false, error: error.message, code: "NETWORK_ERROR", uncertain: false };
    }
    return {
      ok: false,
      error: error instanceof Error ? error.message : "The fallback top-up could not be submitted.",
      uncertain: false,
    };
  }

  const currentPackage = packageResponse.packages.find((entry) => entry.id === mapping.gtopupId);
  if (!currentPackage) {
    return { ok: false, error: "The mapped package is not currently listed by the fallback provider.", uncertain: false };
  }
  if (balance.topupEnabled !== true || balance.EXP !== true) {
    return { ok: false, error: balance.disabledReason || "The Free Fire top-up service is temporarily unavailable.", uncertain: false };
  }

  try {
    const response = await client.createTopup({ playerId, packageId: mapping.gtopupId });
    return { ok: true, packageId: currentPackage.id, packageName: currentPackage.name, response };
  } catch (error) {
    if (error instanceof GTopupApiError) {
      const uncertain = error.status >= 500 || error.status < 300;
      return { ok: false, error: error.message, code: `HTTP_${error.status}`, uncertain };
    }
    if (error instanceof GTopupNetworkError) {
      return { ok: false, error: error.message, code: "NETWORK_ERROR", uncertain: true };
    }
    return {
      ok: false,
      error: error instanceof Error ? error.message : "The fallback top-up could not be submitted.",
      uncertain: false,
    };
  }
}

export function isShop2TopupOutOfStock(error: unknown): boolean {
  const code = error && typeof error === "object" && "code" in error
    ? String((error as { code?: unknown }).code ?? "")
    : "";
  return code.toUpperCase() === "OUT_OF_STOCK";
}

export function getGTopupOrderId(providerResponse: unknown): string | null {
  if (!providerResponse || typeof providerResponse !== "object" || Array.isArray(providerResponse)) return null;
  const response = providerResponse as Record<string, unknown>;
  if (response.provider !== "gtopup") return null;
  return typeof response.gtopupOrderId === "string" && response.gtopupOrderId.trim()
    ? response.gtopupOrderId
    : null;
}

export function isGTopupCreationUncertain(providerResponse: unknown): boolean {
  if (!providerResponse || typeof providerResponse !== "object" || Array.isArray(providerResponse)) return false;
  const response = providerResponse as Record<string, unknown>;
  if (response.creationUncertain === true) return true;
  const fallback = response.fallback && typeof response.fallback === "object"
    ? response.fallback as Record<string, unknown>
    : null;
  if (fallback?.creationUncertain === true) return true;
  const adminAttempt = response.adminAttempt && typeof response.adminAttempt === "object"
    ? response.adminAttempt as Record<string, unknown>
    : null;
  return response.provider === "gtopup" && adminAttempt?.state === "creating" && !getGTopupOrderId(response);
}
