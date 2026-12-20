export { cn } from "cn"

export function formatPrice(
  price: number | string | { toNumber(): number }
): string {
  const value =
    typeof price === "object" && typeof price.toNumber === "function"
      ? price.toNumber()
      : Number(price);
  return new Intl.NumberFormat("en-ET", {
    style: "currency",
    currency: "ETB",
  }).format(value);
}

/**
 * Recursively converts Prisma `Decimal` instances to plain `number`s so they
 * survive the Server → Client (RSC) boundary.
 *
 * Why the return type is `T` (identity) and not a `Serialized<T>` mapped type:
 * Prisma's `Json` column types are themselves recursive (`Prisma.JsonValue`),
 * so any depth-limited mapped type produces *different* shapes for the same
 * field at different nesting depths — which makes TS report
 *   "Two different types with this name exist, but they are unrelated"
 * on any model that carries a Json column (`Product.providerResponse`, …).
 *
 * Practical contract: `Decimal` → `number` at runtime; the compiler keeps the
 * Prisma types. Consumers use `Number(x)` or `formatPrice(x)` (both accept
 * `number`, `string`, and `Decimal`), so nothing else needs to know.
 */
export function serializeDecimals<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return value;

  if (
    typeof value === "object" &&
    typeof (value as { toNumber?: unknown }).toNumber === "function"
  ) {
    return (value as unknown as { toNumber: () => number }).toNumber() as T;
  }

  if (Array.isArray(value)) {
    return value.map((v) => serializeDecimals(v)) as T;
  }

  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
      out[key] = serializeDecimals(v);
    }
    return out as T;
  }

  return value;
}

/** Passthrough alias kept for existing imports. */
export type Serialized<T> = T;