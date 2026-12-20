"use client";

import { IconInfoCircle } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { PAYMENT_GUIDE_HTML } from "@/lib/constants";

export function PaymentGuide() {
  return (
    <Dialog>
      <DialogTrigger render={<Button type="button" variant="outline" size="sm" className="w-full" />}>
        <IconInfoCircle className="size-4" /> Payment guide
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Payment guide</DialogTitle>
          <DialogDescription>Follow these steps so your payment can be verified.</DialogDescription>
        </DialogHeader>
        <div className="prose prose-sm dark:prose-invert max-w-none text-sm leading-6 [&_a]:text-primary [&_a]:underline [&_li]:my-1" dangerouslySetInnerHTML={{ __html: PAYMENT_GUIDE_HTML }} />
      </DialogContent>
    </Dialog>
  );
}
