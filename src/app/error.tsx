"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle,
} from "@/components/ui/empty";
import { IconRefresh } from "@tabler/icons-react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();


  return (
    <div className="mx-4 mt-16">
      <Empty>
        <EmptyHeader>
          <EmptyTitle>Something went wrong</EmptyTitle>
          <EmptyDescription>
            {error.message || "An unexpected error occurred."}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                reset();
                router.refresh();
              }}
            >
              <IconRefresh className="size-4" /> Try again
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => router.push("/")}
            >
              Back to home
            </Button>
          </div>
        </EmptyContent>
      </Empty>
    </div>
  );
}