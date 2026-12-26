import type { ReceiptProvider } from "@/lib/receipt-url";
import type { PaymentProvider } from "@/generated/prisma/enums";

/**
 * The three banks a customer can pay with. The customer *chooses* one
 * before pasting a receipt, but the receipt URL itself is always
 * auto-detected (see `extractReceiptUrlFromInput`) — the choice is a
 * UX hint / pre-selection, never a hard gate. If the user picks Telebirr
 * but pastes a Kaafi receipt, the detected provider wins and the flow
 * continues normally.
 */
export type PaymentMethodKey = ReceiptProvider; // "telebirr" | "coopay" | "kaafi"

export interface PaymentMethodOption {
  key: PaymentMethodKey;
  label: string;
  /** Prisma enum stored on Payment.paymentProvider. */
  enumValue: PaymentProvider;
  icon: string;
  /** Fallback glyph used where a premium emoji icon is needed (bot). */
  fallbackGlyph: string;
  premiumEmojiId: string;
}

export const PAYMENT_METHODS: PaymentMethodOption[] = [
  {
    key: "telebirr",
    label: "Telebirr",
    enumValue: "TELEBIRR",
    icon: "/telebirr.png",
    fallbackGlyph: "📱",
    premiumEmojiId: "5796366529855494419",
  },
  {
    key: "kaafi",
    label: "Kaafi Ebirr",
    enumValue: "KAAFIBIRR",
    icon: "/kaafi.png",
    fallbackGlyph: "🏦",
    premiumEmojiId: "5960523624472385611",
  },
  {
    key: "coopay",
    label: "COOPay Ebirr",
    enumValue: "EBIRR",
    icon: "/coopay.png",
    fallbackGlyph: "🏦",
    premiumEmojiId: "5796401744292354501",
  },
];

export function isPaymentMethodKey(value: string): value is PaymentMethodKey {
  return PAYMENT_METHODS.some((m) => m.key === value);
}

export function paymentMethodByKey(key: string | null | undefined) {
  return PAYMENT_METHODS.find((m) => m.key === key) ?? null;
}

/**
 * Resolve which method to show as selected: the auto-detected provider
 * from the pasted receipt always wins over the manual choice.
 */
export function resolveSelectedMethod(
  detected: ReceiptProvider | null | undefined,
  chosen: PaymentMethodKey | null | undefined,
): PaymentMethodKey | null {
  if (detected) return detected;
  return chosen ?? null;
}
