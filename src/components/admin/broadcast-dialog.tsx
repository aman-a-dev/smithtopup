"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import {
  IconSend,
  IconUserX,
  IconX,
} from "@tabler/icons-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  broadcastAnnouncement,
  getAllUsers,
} from "@/actions/admin";
import { cn } from "@/lib/utils";
import { countTelegramCharacters } from "@/lib/telegram-format";
import { PREMIUM_EMOJI_OPTIONS } from "@/bot/emoji";

interface ExcludedUser {
  id: string;
  name: string;
  telegramId: string;
}

interface BroadcastDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const TITLE_MAX = 50;
const MESSAGE_MIN = 10;
const MESSAGE_MAX = 1000;

export function BroadcastDialog({ open, onOpenChange }: BroadcastDialogProps) {
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [isPending, startTransition] = useTransition();
  const messageRef = useRef<HTMLTextAreaElement>(null);

  // Exclusions
  const [excludedUsers, setExcludedUsers] = useState<ExcludedUser[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<ExcludedUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [showResults, setShowResults] = useState(false);

  // Reset when the dialog opens
  useEffect(() => {
    if (!open) return;
    setTitle("");
    setMessage("");
    setExcludedUsers([]);
    setSearchQuery("");
    setSearchResults([]);
    setShowResults(false);
  }, [open]);

  // Debounced search
  useEffect(() => {
    if (!showResults) return;
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    setSearching(true);
    const timeoutId = setTimeout(async () => {
      try {
        const users = (await getAllUsers(trimmed, 10)) as unknown as Array<{
          id: string;
          name: string | null;
          username: string | null;
          telegramId: string;
        }>;

        const excludedIds = new Set(excludedUsers.map((u) => u.id));
        const filtered = users
          .filter((u) => !excludedIds.has(u.id))
          .map((u) => ({
            id: u.id,
            name: u.name ?? u.username ?? u.telegramId,
            telegramId: u.telegramId,
          }));

        setSearchResults(filtered);
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [searchQuery, showResults, excludedUsers]);

  function addExclusion(user: ExcludedUser) {
    setExcludedUsers((prev) => [...prev, user]);
    setSearchQuery("");
    setSearchResults([]);
    setShowResults(false);
  }

  function removeExclusion(userId: string) {
    setExcludedUsers((prev) => prev.filter((u) => u.id !== userId));
  }

  const trimmedMessage = message.trim();
  const trimmedTitle = title.trim();
  const messageLength = countTelegramCharacters(trimmedMessage);

  const messageValid =
    messageLength >= MESSAGE_MIN && messageLength <= MESSAGE_MAX;
  const titleValid = trimmedTitle.length === 0 || trimmedTitle.length <= TITLE_MAX;
  const canSubmit = messageValid && titleValid && !isPending;

  function insertPremiumEmoji(value: string) {
    const textarea = messageRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart ?? message.length;
    const end = textarea.selectionEnd ?? start;
    const next = message.slice(0, start) + value + message.slice(end);
    setMessage(next);
    requestAnimationFrame(() => {
      textarea.focus();
      const cursor = start + value.length;
      textarea.setSelectionRange(cursor, cursor);
    });
  }

  function handleSubmit() {
    if (!canSubmit) return;

    startTransition(async () => {
      const loadingId = toast.add({
        type: "loading",
        title: "Broadcasting…",
        description: "Sending your message to all users. Please wait.",
        timeout: 0,
      });

      try {
        const result = await broadcastAnnouncement({
          title: trimmedTitle || undefined,
          message: trimmedMessage,
          excludeUserIds:
            excludedUsers.length > 0
              ? excludedUsers.map((u) => u.id)
              : undefined,
        });

        if (!result.ok) {
          toast.add({
            type: "error",
            title: "Broadcast failed",
            description: result.error,
          });
          return;
        }

        toast.add({
          type: "success",
          title: "Broadcast sent",
          description:
            result.total === 0
              ? "No users matched (all excluded?)."
              : `${result.sent} sent · ${result.failed} failed · ${result.total} total`,
        });
        onOpenChange(false);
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
    <Dialog
      open={open}
      onOpenChange={isPending ? undefined : onOpenChange}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Send announcement</DialogTitle>
          <DialogDescription>
            Broadcast a message to all users via the Telegram bot. Nothing
            is stored — this is a one-shot send.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* ── Title ── */}
          <div className="space-y-1.5">
            <label
              htmlFor="broadcast-title"
              className="text-xs font-medium"
            >
              Title{" "}
              <span className="text-muted-foreground">(optional)</span>
            </label>
            <Input
              id="broadcast-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. New product added!"
              maxLength={TITLE_MAX}
              disabled={isPending}
            />
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>Shown as bold text above your message.</span>
              <span
                className={cn(
                  !titleValid && "text-destructive",
                )}
              >
                {trimmedTitle.length}/{TITLE_MAX}
              </span>
            </div>
          </div>

          {/* ── Message ── */}
          <div className="space-y-1.5">
            <label
              htmlFor="broadcast-message"
              className="text-xs font-medium"
            >
              Message
            </label>
            <div className="flex flex-wrap gap-1">
              {PREMIUM_EMOJI_OPTIONS.map((emoji) => (
                <button
                  key={emoji.key}
                  type="button"
                  title={`Add ${emoji.label}`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => insertPremiumEmoji(emoji.value)}
                  disabled={isPending}
                  className="rounded-md border px-2 py-1 text-sm hover:bg-muted disabled:opacity-50"
                >
                  <span dangerouslySetInnerHTML={{ __html: emoji.value }} />
                </button>
              ))}
            </div>
            <textarea
              id="broadcast-message"
              ref={messageRef}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Type your announcement…"
              rows={5}
              disabled={isPending}
              className="w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50"
            />
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>Premium emoji tags count only their fallback glyph.</span>
              <span
                className={cn(
                  messageLength < MESSAGE_MIN &&
                  "text-amber-600 dark:text-amber-400",
                  messageLength > MESSAGE_MAX && "text-destructive",
                )}
              >
                {messageLength}/{MESSAGE_MAX}
              </span>
            </div>
          </div>

          {/* ── Exclude users ── */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium">
              Exclude users{" "}
              <span className="text-muted-foreground">(optional)</span>
            </label>

            {excludedUsers.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {excludedUsers.map((u) => (
                  <span
                    key={u.id}
                    className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs"
                  >
                    <IconUserX className="size-3 shrink-0 text-muted-foreground" />
                    <span className="max-w-[110px] truncate">{u.name}</span>
                    <button
                      type="button"
                      onClick={() => removeExclusion(u.id)}
                      disabled={isPending}
                      className="text-muted-foreground hover:text-foreground disabled:opacity-50"
                      aria-label={`Remove ${u.name} from exclusions`}
                    >
                      <IconX className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="relative">
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => setShowResults(true)}
                onBlur={() => {
                  // Give the user a tick to click a result before we hide
                  setTimeout(() => setShowResults(false), 150);
                }}
                placeholder="Search users by name or Telegram ID"
                disabled={isPending}
              />
              {searching && (
                <div className="absolute right-2 top-1/2 -translate-y-1/2">
                  <Spinner className="size-4" />
                </div>
              )}
            </div>

            {showResults && searchResults.length > 0 && (
              <div className="max-h-48 overflow-y-auto rounded-md border bg-popover shadow-md">
                {searchResults.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => addExclusion(u)}
                    disabled={isPending}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-muted disabled:opacity-50"
                  >
                    <span className="truncate font-medium">{u.name}</span>
                    <span className="shrink-0 font-mono text-muted-foreground">
                      {u.telegramId}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={!canSubmit}
          >
            {isPending ? (
              <Spinner className="size-4" />
            ) : (
              <IconSend className="size-4" />
            )}
            Send announcement
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}