"use client";

import { useCallback, useEffect, useState } from "react";
import { getAllUsers } from "@/actions/admin";
import { UserDetailsDialog } from "@/components/admin/user-details-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import { IconRefresh, IconSearch } from "@tabler/icons-react";
import type { UserRole } from "@/generated/prisma/enums";

// ─────────────────────────────────────────────
// Avatar with robust error fallback. Telegram avatar URLs sometimes
// expire, return 404, or serve mixed-content — Radix's default fallback
// doesn't always kick in, so we track errors explicitly.
// ─────────────────────────────────────────────

function UserAvatar({ user }: { user: AdminUser }) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [user.id, user.avatar]);

  const src =
    user.avatar &&
      (user.avatar.startsWith("http://") || user.avatar.startsWith("https://"))
      ? user.avatar
      : null;

  const showImage = !!src && !imgFailed;

  return (
    <Avatar>
      {showImage ? (
        <AvatarImage
          key={src}
          src={src}
          alt={user.name ?? user.telegramId}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          onLoadingStatusChange={(status) => {
            if (status === "error") setImgFailed(true);
          }}
        />
      ) : null}
      <AvatarFallback>{initials(user)}</AvatarFallback>
    </Avatar>
  );
}
/** Shape returned by `getAllUsers` after `serializeDecimals`. */
type AdminUser = {
  id: string;
  avatar: string | null;
  telegramId: string;
  username: string | null;
  name: string | null;
  phone: string | null;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
  _count: { orders: number; favourites: number };
};

function initials(user: AdminUser) {
  const source = user.name ?? user.username ?? user.telegramId;
  return source.slice(0, 2).toUpperCase();
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [activeSearch, setActiveSearch] = useState("");

  const load = useCallback(async (query: string) => {
    setLoading(true);
    setError(null);
    try {
      const result = await getAllUsers(query || undefined);
      setUsers(result as unknown as AdminUser[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(activeSearch);
  }, [load, activeSearch]);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveSearch(searchInput.trim());
  };

  return (
    <div className="space-y-6 mx-5 my-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-semibold">Users</h1>
          <p className="text-sm text-muted-foreground">
            Browse every account, drill into their orders, favourites, and
            payments.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void load(activeSearch)}
          disabled={loading}
        >
          <IconRefresh className="size-4" />
          Refresh
        </Button>
      </div>

      <form onSubmit={onSubmit} className="flex gap-2">
        <div className="relative flex-1">
          <IconSearch className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by name, username, or Telegram ID"
            className="pl-9"
            aria-label="Search users"
          />
        </div>
        <Button type="submit" disabled={loading}>
          Search
        </Button>
      </form>

      {loading && (
        <div className="space-y-3">
          <Skeleton className="h-10 w-full" />
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      )}

      {!loading && error && (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Couldn&apos;t load users</EmptyTitle>
            <EmptyDescription>{error}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              variant="outline"
              onClick={() => void load(activeSearch)}
            >
              <IconRefresh className="size-4" />
              Retry
            </Button>
          </EmptyContent>
        </Empty>
      )}

      {!loading && !error && users && users.length === 0 && (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No users found</EmptyTitle>
            <EmptyDescription>
              {activeSearch
                ? "No accounts match that search."
                : "No users have signed up yet."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      {!loading && !error && users && users.length > 0 && (
        <div className="rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead>Telegram ID</TableHead>
                <TableHead>Role</TableHead>
                <TableHead className="text-right">Orders</TableHead>
                <TableHead className="text-right">Favourites</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead className="w-24 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((user) => (
                <TableRow key={user.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <UserAvatar user={user} />
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate font-medium">
                          {user.name ?? "Unnamed user"}
                        </span>
                        {user.username ? (
                          <span className="truncate text-xs text-muted-foreground">
                            @{user.username}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {user.telegramId}
                  </TableCell>
                  <TableCell>
                    <span
                      className={
                        user.role === "ADMIN"
                          ? "rounded-md bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground"
                          : "rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground"
                      }
                    >
                      {user.role}
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {user._count.orders}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {user._count.favourites}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDate(user.createdAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <UserDetailsDialog
                      userId={user.id}
                      userName={
                        user.name ?? user.username ?? user.telegramId
                      }
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}