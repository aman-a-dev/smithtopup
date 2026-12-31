/**
 * GTOPUP External API client
 *
 * Base URL: https://api.gtopup.co
 * Authentication: x-api-key header on every request.
 *
 * IMPORTANT:
 * - Keep this client on the server. Never expose GTOPUP_API_KEY to a browser.
 * - `packageName` in the create-order request is an integer package ID from
 *   GET /api/v1/external/packages.
 * - Do not automatically retry createTopup(): a timed-out POST may still have
 *   created an order.
 */

export type GTopupPackage = {
  id: number;
  name: string;
  price: number;
};

export type GTopupPackagesResponse = {
  success: true;
  packages: GTopupPackage[];
};

export type GTopupBalanceResponse = {
  success: true;
  balance: number;
  topupEnabled: boolean;
  S2G?: boolean;
  RZR?: boolean;
  EXP?: boolean;
  disabledReason: string | null;
};

export type GTopupOrderStatus = "pending" | "completed" | "failed";

export type GTopupCreateOrderResponse = {
  success: true;
  message: string;
  orderId: string;
  playerId: string;
  packageName: string;
  points: number;
  status: GTopupOrderStatus;
  remainingPoints?: number;
};

export type GTopupOrder = {
  id: string;
  playerId: string;
  packageName: string;
  points: number;
  status: GTopupOrderStatus;
  source: string;
  createdAt: string;
  completedAt: string | null;
  failReason: string | null;
};

export type GTopupCheckOrderResponse = {
  success: true;
  order: GTopupOrder;
};

export type GTopupApiErrorBody = {
  success?: false;
  message?: string;
  required?: number;
  available?: number;
  [key: string]: unknown;
};

export type GTopupClientOptions = {
  apiKey: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
};

export class GTopupApiError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.name = "GTopupApiError";
    this.status = status;
    this.body = body;
  }
}

export class GTopupNetworkError extends Error {
  readonly cause: unknown;

  constructor(message: string, cause: unknown) {
    super(message);
    this.name = "GTopupNetworkError";
    this.cause = cause;
  }
}

export class GTopupClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: GTopupClientOptions) {
    if (!options.apiKey?.trim()) {
      throw new Error("GTOPUP API key is required.");
    }

    this.apiKey = options.apiKey.trim();
    this.baseUrl = (options.baseUrl ?? "https://api.gtopup.co").replace(/\/+$/, "");
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private async request<T>(
    path: string,
    init: RequestInit = {},
  ): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        ...init,
        headers: {
          Accept: "application/json",
          "x-api-key": this.apiKey,
          ...(init.body ? { "Content-Type": "application/json" } : {}),
          ...init.headers,
        },
        signal: controller.signal,
      });

      let body: unknown;
      try {
        body = await response.json();
      } catch {
        body = null;
      }

      const bodyRecord =
        body && typeof body === "object"
          ? (body as Record<string, unknown>)
          : undefined;

      if (!response.ok || bodyRecord?.success === false) {
        const message =
          typeof bodyRecord?.message === "string"
            ? bodyRecord.message
            : `GTOPUP API request failed with HTTP ${response.status}`;

        throw new GTopupApiError(message, response.status, body);
      }

      if (!bodyRecord || bodyRecord.success !== true) {
        throw new GTopupApiError(
          "GTOPUP returned an unexpected response.",
          response.status,
          body,
        );
      }

      return body as T;
    } catch (error) {
      if (error instanceof GTopupApiError) throw error;

      throw new GTopupNetworkError(
        error instanceof Error && error.name === "AbortError"
          ? `GTOPUP request timed out after ${this.timeoutMs}ms.`
          : "Could not connect to GTOPUP API.",
        error,
      );
    } finally {
      clearTimeout(timeout);
    }
  }

  /** GET /api/v1/external/packages */
  getPackages(): Promise<GTopupPackagesResponse> {
    return this.request<GTopupPackagesResponse>(
      "/api/v1/external/packages",
      { method: "GET" },
    );
  }

  /** GET /api/v1/external/balance */
  getBalance(): Promise<GTopupBalanceResponse> {
    return this.request<GTopupBalanceResponse>(
      "/api/v1/external/balance",
      { method: "GET" },
    );
  }

  /**
   * POST /api/v1/external/topup
   *
   * packageId is the integer `id` from getPackages(). The provider's API
   * calls this request field `packageName`, despite it being an integer ID.
   *
   * This method deliberately does not retry automatically.
   */
  createTopup(input: {
    playerId: string;
    packageId: number;
  }): Promise<GTopupCreateOrderResponse> {
    const playerId = input.playerId.trim();

    if (!playerId) {
      throw new Error("playerId is required.");
    }
    if (!Number.isInteger(input.packageId) || input.packageId <= 0) {
      throw new Error("packageId must be a positive integer.");
    }

    return this.request<GTopupCreateOrderResponse>(
      "/api/v1/external/topup",
      {
        method: "POST",
        body: JSON.stringify({
          playerId,
          packageName: input.packageId,
        }),
      },
    );
  }

  /** GET /api/v1/external/check-order/:orderId */
  checkOrder(orderId: string): Promise<GTopupCheckOrderResponse> {
    const id = orderId.trim();

    if (!id) {
      throw new Error("orderId is required.");
    }

    return this.request<GTopupCheckOrderResponse>(
      `/api/v1/external/check-order/${encodeURIComponent(id)}`,
      { method: "GET" },
    );
  }
}

/**
 * Optional helper: poll an existing order until it is completed or failed.
 * It returns the final provider order object.
 *
 * This is a sequence of GET requests only. It does not create or retry orders.
 */
export async function waitForGTopupOrder(
  client: GTopupClient,
  orderId: string,
  options: {
    intervalMs?: number;
    timeoutMs?: number;
    onUpdate?: (order: GTopupOrder) => void;
  } = {},
): Promise<GTopupOrder> {
  const intervalMs = options.intervalMs ?? 3_000;
  const timeoutMs = options.timeoutMs ?? 120_000;
  const startedAt = Date.now();

  if (intervalMs < 250) {
    throw new Error("intervalMs must be at least 250ms.");
  }

  while (Date.now() - startedAt < timeoutMs) {
    const result = await client.checkOrder(orderId);
    const order = result.order;

    options.onUpdate?.(order);

    if (order.status === "completed" || order.status === "failed") {
      return order;
    }

    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }

  throw new Error(
    `Timed out waiting for GTOPUP order ${orderId}. The order may still be processing; check it again later.`,
  );
}
