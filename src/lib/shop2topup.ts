const BASE_URL = "https://shop2topup.com/api/endpoints/v1";

function getHeaders(): Record<string, string> {
  const key = process.env.SHOP2TOPUP_API_KEY;
  if (!key) throw new Error("SHOP2TOPUP_API_KEY environment variable is not set");
  return { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
}

interface ApiEnvelope<T> {
  success: boolean;
  error?: {
    code: string;
    message: string;
    action: string;
    retryable: boolean;
    retry_after: number | null;
    details?: Record<string, unknown>;
  };
}

async function request<T>(
  path: string,
  init?: RequestInit,
): Promise<ApiEnvelope<T>> {
  const headers: Record<string, string> = { ...getHeaders() };
  if (init?.headers) Object.assign(headers, init.headers as Record<string, string>);

  const res = await fetch(`${BASE_URL}${path}`, { ...init, headers });

  if (res.status === 429) {
    const wait = Number(res.headers.get("Retry-After") || 5);
    await new Promise((r) => setTimeout(r, wait * 1000));
    return request<T>(path, init);
  }

  const body = (await res.json()) as ApiEnvelope<T>;

  if (!res.ok || body.success === false) {
    const err = body.error ?? ({} as ApiEnvelope<T>["error"]);
    throw Object.assign(new Error(err?.code || `HTTP_${res.status}`), {
      code: err?.code,
      status: res.status,
      details: err?.details,
      retryable: err?.retryable,
      retryAfter: err?.retry_after,
    });
  }

  return body;
}

/* ---------- Account ---------- */

export interface AccountInfo {
  id?: number;
  email?: string;
  username?: string;
  client_type?: string;
  wallet: string;          // always present
  enabled?: boolean;       // may be omitted (treat missing as enabled)
  verified?: boolean;
  created_at?: string;
}

export async function getAccount() {
  return request<{ account: AccountInfo }>("/account");
}

/* ---------- Catalog ---------- */

export interface BigCategory {
  id: number;
  name: string;
  description?: string;
}

export async function getBigCategories(forUI = true) {
  const qs = forUI ? "?for_ui=true" : "";
  return request<{ big_categories: BigCategory[] }>(
    `/catalog/big-categories${qs}`,
  );
}

export async function getAppBigCategories(forUI = true) {
  const response = await getBigCategories(forUI);

  // Cast the response to access the payload, since ApiEnvelope<T> lacks T's properties
  const data = response as unknown as { big_categories: BigCategory[] };
  const bigCategories = data.big_categories ?? [];

  const filtered = bigCategories.filter(
    (bc) => Number(bc.id) === 1 || Number(bc.id) === 2,
  );

  return { ...response, big_categories: filtered };
}

export interface Category {
  id: number;
  name: string;
  description?: string;
  big_category_id: number;
  big_category_name: string;
}

export async function getCategories(params?: {
  bigCategoryId?: number;
  forUI?: boolean;
}) {
  const qs = new URLSearchParams();
  if (params?.bigCategoryId) qs.set("bigCategoryId", String(params.bigCategoryId));
  if (params?.forUI) qs.set("for_ui", "true");
  return request<{ categories: Category[] }>(
    `/catalog/categories${qs.toString() ? `?${qs}` : ""}`,
  );
}

export interface SubCategory {
  item_id: number;
  name: string;
  description?: string;
  category_id: number;
  category_name: string;
  price: string;
  in_stock: boolean;
  product_type: "topup" | "voucher";
}

export async function getSubCategories(categoryId?: number) {
  const qs = categoryId ? `?categoryId=${categoryId}` : "";
  return request<{ subcategories: SubCategory[] }>(
    `/catalog/subcategories${qs}`,
  );
}

export interface PriceInfo {
  item_id: number;
  item_name: string;
  unit_price: string;
  currency: string;
  original_price: string;
  discount_applied: boolean;
  in_stock: boolean;
  timestamp: string;
}

export async function getSubCategoryPrice(subCategoryId: number) {
  return request<{ price: PriceInfo }>(
    `/catalog/subcategory/${subCategoryId}/price`,
  );
}

export interface RequirementField {
  field_name: string;
  data_type: "text" | "number" | "single_select" | "multi_select";
  placeholder?: string;
  select_options?: string[];
}

export async function getCategoryRequirements(categoryId: number) {
  return request<{ requirements: RequirementField[] }>(
    `/catalog/category/${categoryId}/requirements`,
  );
}

/* ---------- Player Validation ---------- */

export interface PlayerInfo {
  player_id: string;
  player_name: string;
  region: string;
}

export async function validatePlayer(data: {
  sub_category_id: number;
  player_id: string | number;
  requirements?: Record<string, string>;
}) {
  const response = await request<{ player: PlayerInfo }>("/player/validate", {
    method: "POST",
    body: JSON.stringify(data),
  });

  // The official docs (shop2topup.com/en/reseller-api/docs/player#validate)
  // document the player payload under `player`:
  //   { "success": true, "player": { "player_id": ..., "player_name": ..., "region": ... } }
  // but the live API has been observed returning it under `data` instead:
  //   { "success": true, "data": { "player_id": ..., "player_name": ..., "region": ... } }
  // Normalize both shapes here so every caller can keep reading `response.player`.
  const raw = response as unknown as {
    player?: PlayerInfo;
    data?: PlayerInfo;
  };
  const player = raw.player ?? raw.data;

  return { ...response, player };
}

/* ---------- Orders ---------- */

export interface OrderSubTransaction {
  id: number;
  status: "pending" | "completed" | "refunded";
  player_id: string;
  player_name: string;
  amount: string;
  created_at: string;
  completed_at?: string;
}

export interface OrderVoucher {
  code: string;
  serial_number?: string;
  expiry_date?: string;
}

export interface OrderItem {
  order_id: string;
  status: "pending" | "completed" | "refunded" | "partial";
  player_id: string;
  player_name: string | null;
  subcategory_name: string;
  quantity: number;
  charged_amount: string;
  currency: string;
  created_at: string;
  completed_at?: string;
  vouchers?: OrderVoucher[];
  sub_transactions?: OrderSubTransaction[];
}

export async function listOrders(params?: {
  page?: number;
  limit?: number;
  status?: string;
  created_after?: string;
  created_before?: string;
}) {
  const qs = new URLSearchParams();
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  if (params?.status) qs.set("status", params.status);
  if (params?.created_after) qs.set("created_after", params.created_after);
  if (params?.created_before) qs.set("created_before", params.created_before);
  return request<{
    orders: OrderItem[];
    pagination: { page: number; limit: number; total: number; total_pages: number };
  }>(`/orders${qs.toString() ? `?${qs}` : ""}`);
}

export async function getOrder(orderId: string) {
  return request<{ order: OrderItem }>(`/orders/${orderId}`);
}

export async function batchOrders(orderIds: string[]) {
  return request<{ orders: OrderItem[]; not_found: string[] }>("/orders/batch", {
    method: "POST",
    body: JSON.stringify({ order_ids: orderIds }),
  });
}

export async function createOrder(data: {
  order_id: string; // required per docs — used as idempotency key
  sub_category_id: number;
  quantity: number;
  requirements: Record<string, string>;
  expected_unit_price?: string; // docs show string, e.g. "0.950000"
}) {
  return request<{ order: OrderItem }>("/orders/create", {
    method: "POST",
    body: JSON.stringify(data),
  });
}