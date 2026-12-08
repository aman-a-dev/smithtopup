"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { IconTrash } from "@tabler/icons-react";

export type DeleteResult =
  | { ok: true }
  | { ok: false; error: string };

interface DeleteButtonProps {
  label: string;
  description: string;
  onDelete: () => Promise<DeleteResult>;
  onDeleted?: () => void;
}

export function DeleteButton({
  label,
  description,
  onDelete,
  onDeleted,
}: DeleteButtonProps) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function handleConfirm() {
    startTransition(async () => {
      const loadingId = toast.add({
        type: "loading",
        title: `Deleting ${label}…`,
        timeout: 0,
      });
      try {
        const res = await onDelete();
        if (!res.ok) {
          toast.add({ type: "error", title: "Delete failed", description: res.error });
          return;
        }
        toast.add({ type: "success", title: "Deleted", description: `${label} removed.` });
        setOpen(false);
        onDeleted?.();
      } catch {
        toast.add({
          type: "error",
          title: "Something went wrong",
          description: "Please try again.",
        });
      } finally {
        toast.close(loadingId);
      }
    });
  }

  return (
    <>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Delete ${label}`}
        onClick={() => setOpen(true)}
        className="text-destructive hover:text-destructive"
      >
        <IconTrash className="size-4" />
      </Button>

      <Dialog open={open} onOpenChange={pending ? undefined : setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {label}?</DialogTitle>
            <DialogDescription>{description} This cannot be undone.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleConfirm} disabled={pending}>
              {pending ? <Spinner className="size-4" /> : null}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}