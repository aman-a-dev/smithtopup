"use client";

import { useRouter } from "next/navigation";
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
} from "@/components/ui/empty";
import { Button } from "@/components/ui/button";

interface AdminErrorStateProps {
  message: string;
}

/** Shown when the dashboard's data couldn't be loaded at all. */
export function AdminErrorState({ message }: AdminErrorStateProps) {
  const router = useRouter();

  return (
    <Empty className="mt-8">
      <EmptyHeader>
        <EmptyTitle>Couldn&apos;t load the dashboard</EmptyTitle>
        <EmptyDescription>{message}</EmptyDescription>
      </EmptyHeader>
      <Button
        type="button"
        variant="outline"
        onClick={() => router.refresh()}
        className="mt-2"
      >
        Try again
      </Button>
    </Empty>
  );
}
