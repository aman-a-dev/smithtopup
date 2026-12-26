"use client";

import Image from "next/image";
import { IconLink } from "@tabler/icons-react";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  PAYMENT_METHODS,
  resolveSelectedMethod,
  type PaymentMethodKey,
} from "@/lib/payment-methods";
import type { ReceiptProvider } from "@/lib/receipt-url";
import { receiptProviderLabel } from "@/lib/receipt-url";
import { cn } from "@/lib/utils";

/**
 * Bank picker shown before the receipt field. The customer chooses one,
 * but the receipt URL is always auto-detected — if they paste a receipt
 * from a different bank, the detected provider wins and is highlighted.
 */
export function PaymentMethodPicker({
  chosen,
  onChosenChange,
  detected,
  disabled,
}: {
  chosen: PaymentMethodKey | null;
  onChosenChange: (key: PaymentMethodKey) => void;
  detected?: ReceiptProvider | null;
  disabled?: boolean;
}) {
  const selected = resolveSelectedMethod(detected ?? null, chosen);
  const overridden = Boolean(detected && chosen && detected !== chosen);

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">
        Choose your payment method
      </p>
      <RadioGroup
        value={selected ?? ""}
        onValueChange={(value) => {
          if (typeof value === "string" && value) onChosenChange(value as PaymentMethodKey);
        }}
        disabled={disabled}
        aria-label="Payment method"
        className="grid grid-cols-3 gap-2"
      >
        {PAYMENT_METHODS.map((method) => {
          const isSelected = selected === method.key;
          const isDetected = detected === method.key;
          return (
            <label
              key={method.key}
              className={cn(
                "flex min-w-0 cursor-pointer flex-col items-center gap-1.5 rounded-lg border px-2 py-2.5 text-center transition-colors",
                isSelected
                  ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                  : "text-muted-foreground hover:bg-muted/50",
              )}
            >
              <RadioGroupItem value={method.key} className="sr-only" aria-label={method.label} />
              <Image
                src={method.icon}
                alt=""
                width={28}
                height={28}
                className="size-7 shrink-0 rounded-md object-contain"
              />
              <span className="w-full truncate text-[11px] font-medium leading-tight">
                {method.label}
              </span>
              {isDetected ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-primary">
                  <IconLink className="size-3" /> Detected
                </span>
              ) : null}
            </label>
          );
        })}
      </RadioGroup>
      {overridden ? (
        <p className="text-[11px] text-muted-foreground" role="status">
          You chose {receiptProviderLabel(chosen!)} but your receipt is from{" "}
          {receiptProviderLabel(detected!)} — we&apos;ll use the detected one automatically.
        </p>
      ) : (
        <p className="text-[11px] text-muted-foreground">
          Tip: pick the bank you&apos;ll pay from. If the receipt comes from a
          different bank, we detect it automatically and continue.
        </p>
      )}
    </div>
  );
}
