"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle,
} from "@/components/ui/empty";
import { IconRefresh } from "@tabler/icons-react";

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();

  useEffect(() => {
    // Surface the real error in the browser console (open in a tab to see).
    console.error("[admin error boundary]", error);
  }, [error]);

  return (
    <div className="mx-4 mt-16">
      <Empty>
        <EmptyHeader>
          <EmptyTitle>Something went wrong in the admin panel</EmptyTitle>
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
              onClick={() => router.push("/admin")}
            >
              Back to dashboard
            </Button>
          </div>
        </EmptyContent>
      </Empty>
    </div>
  );
}