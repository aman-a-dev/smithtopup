export type ReceiptProvider = "telebirr" | "coopay" | "kaafi";

export interface ExtractedReceiptUrl {
  url: string;
  provider: ReceiptProvider;
  reference: string;
}

/** Find a supported bank receipt URL in a URL or a pasted SMS/message. */
export function extractReceiptUrlFromInput(raw: string): ExtractedReceiptUrl | null {
  const candidates: string[] = raw.match(/https?:\/\/[^\s<>"']+/gi) ?? [];
  if (/^https?:\/\//i.test(raw.trim())) candidates.unshift(raw.trim());

  for (const candidate of candidates) {
    const cleaned = candidate.replace(/[),.;!?\]}>'"]+$/g, "");
    let parsed: URL;
    try {
      parsed = new URL(cleaned);
    } catch {
      continue;
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") continue;

    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.replace(/\/+$/, "");
    if (host === "transactioninfo.ethiotelecom.et") {
      const match = path.match(/^\/receipt\/([a-z0-9]{6,32})$/i);
      if (match) {
        const reference = match[1].toUpperCase();
        return {
          provider: "telebirr",
          reference,
          url: `https://transactioninfo.ethiotelecom.et/receipt/${reference}`,
        };
      }
    }
    if (host === "receipt.ebirr.com") {
      const match = path.match(/^\/(coopay|kaafimf)\/([a-z0-9_-]+)$/i);
      if (match) {
        const provider = match[1].toLowerCase() === "coopay" ? "coopay" : "kaafi";
        const reference = `${provider.toUpperCase()}-${match[2]}`;
        return {
          provider,
          reference,
          url: `https://receipt.ebirr.com/${provider === "coopay" ? "coopay" : "kaafimf"}/${match[2]}`,
        };
      }
    }
  }
  return null;
}

export function receiptProviderLabel(provider: ReceiptProvider): string {
  return provider === "coopay" ? "COOPay Ebirr" : provider === "kaafi" ? "Kaafi Ebirr" : "Telebirr";
}

export function matchesAllowedReceiverName(
  actual: string | null | undefined,
  allowedNames: readonly string[],
): boolean {
  if (!actual) return false;
  const normalise = (value: string) => value.toLocaleUpperCase().replace(/[^\p{L}\p{N}]/gu, "");
  const received = normalise(actual);
  return allowedNames.some((name) => normalise(name) === received);
}
