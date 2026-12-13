"use client";

import { useState } from "react";
import { IconCheck, IconCopy } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";

export function CopyValue({ value, label = "Copy value" }: { value: string | number | null | undefined; label?: string }) {
  const [copied, setCopied] = useState(false);
  if (value == null || value === "") return null;

  const copy = async () => {
    const text = String(value);
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
      else {
        const input = document.createElement("textarea");
        input.value = text;
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.appendChild(input);
        input.select();
        document.execCommand("copy");
        input.remove();
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      window.prompt(`Copy ${label.toLowerCase()}`, text);
    }
  };

  return (
    <Button type="button" variant="ghost" size="icon-xs" onClick={() => void copy()} aria-label={`${label}: ${value}`} title={copied ? "Copied" : label}>
      {copied ? <IconCheck className="size-3.5" /> : <IconCopy className="size-3.5" />}
    </Button>
  );
}
