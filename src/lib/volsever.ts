const VOLSEVER_BASE_URL = "https://gate.volsever.com";

function getVolseverHeaders(): Record<string, string> {
  const key = process.env.VOLSEVER_API_KEY;
  if (!key) throw new Error("VOLSEVER_API_KEY environment variable is not set");
  return { "X-API-KEY": key, "Content-Type": "application/json" };
}

/* ---------- Types ---------- */

export interface VolseverGameData {
  /** Game name, e.g. "Free Fire MENA Region" (nullable per schema) */
  game: string | null;
  /** In-game nickname returned by the API (nullable per schema) */
  username: string | null;
  /** The player's ID, echoed back as a string */
  user_id: string;
  /** Zone ID — always null for MENA */
  zone: string | null;

  /* Extra fields present in the example but not in the schema; mark optional */
  region?: string;
  level?: number;
  /** Unix timestamp as string, e.g. "1597176943" */
  last_login?: string;
  credit_score?: number;
}

export interface VolseverResponse {
  status: boolean;
  code: number;
  message: string;
  data?: VolseverGameData;
}

/* ---------- Core request helper ---------- */

async function volseverRequest<T>(
  path: string,
  init?: RequestInit,
): Promise<VolseverResponse & { data: T }> {
  const headers: Record<string, string> = { ...getVolseverHeaders() };
  if (init?.headers) Object.assign(headers, init.headers as Record<string, string>);

  const res = await fetch(`${VOLSEVER_BASE_URL}${path}`, { ...init, headers });

  let body: VolseverResponse;
  try {
    body = (await res.json()) as VolseverResponse;
  } catch {
    throw new Error(`Volsever API error ${res.status}: non-JSON response`);
  }

  // The API can return HTTP 200 with status:false on some failures,
  // so check both the HTTP status and the envelope's status flag.
  if (!res.ok || body.status === false) {
    throw Object.assign(
      new Error(body.message || `Volsever API error ${res.status}`),
      {
        code: body.code ?? res.status,
        status: res.status,
        volseverMessage: body.message,
      },
    );
  }

  return body as VolseverResponse & { data: T };
}

/* ---------- Free Fire MENA ---------- */

/**
 * Validates a Free Fire MENA player ID and returns the in-game username.
 *
 * GET /proxy/api/game/free-fire-mena?id={playerId}
 * Auth: X-API-KEY header
 */
export async function validateFreeFireMenaPlayer(
  playerId: string | number,
): Promise<VolseverGameData> {
  const id = String(playerId).trim();
  if (!id) throw new Error("playerId is required");

  const res = await volseverRequest<VolseverGameData>(
    `/proxy/api/game/free-fire-mena?id=${encodeURIComponent(id)}`,
    { method: "GET" },
  );

  return res.data;
}

/** Convenience boolean wrapper — true if the account exists. */
export async function isFreeFireMenaPlayerValid(
  playerId: string | number,
): Promise<boolean> {
  try {
    const data = await validateFreeFireMenaPlayer(playerId);
    return Boolean(data.username);
  } catch {
    return false;
  }
}

/* ---------- Generic game checker (other games) ---------- */

/**
 * Generic version for any game under the "Game Checker" family.
 * Only the path segment after /proxy/api/game/ changes per game.
 *
 * @example checkGameId("free-fire-mena", "686631178")
 * @example checkGameId("mobile-legends-id", "12345678", { zone: "2001" })
 */
export async function checkGameId(
  gameSlug: string,
  playerId: string | number,
  options?: { zone?: string | number },
): Promise<VolseverGameData> {
  const qs = new URLSearchParams({ id: String(playerId) });
  if (options?.zone !== undefined) qs.set("zone", String(options.zone));

  const res = await volseverRequest<VolseverGameData>(
    `/proxy/api/game/${encodeURIComponent(gameSlug)}?${qs.toString()}`,
    { method: "GET" },
  );

  return res.data;
}