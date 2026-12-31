"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getAllUsersPaginated,
  getUserDetails,
  getUserReferrals,
  deleteUser,
  type AdminUserDetails,
} from "@/actions/admin";
import { UserDetailsDialog } from "@/components/admin/user-details-dialog";
import { RelationDialog } from "@/components/admin/relation-dialog";
import { CopyValue } from "@/components/admin/copy-value";
import { DeleteButton } from "@/components/admin/delete-button";
import { Badge } from "@/components/ui/badge";
import { BooleanBadge, OrderStatusBadge, PaymentStatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle,
} from "@/components/ui/empty";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Avatar, AvatarFallback, AvatarImage,
} from "@/components/ui/avatar";
import {
  IconRefresh, IconSearch, IconEye, IconShoppingCart, IconHeart, IconCreditCard, IconUsers, IconHandClick,
} from "@tabler/icons-react";
import type { UserRole } from "@/generated/prisma/enums";
import { formatPrice } from "@/lib/utils";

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
  balance: string;
  _count: { orders: number; manualOrders: number; favourites: number };
};

function initials(user: AdminUser) {
  return (user.name ?? user.username ?? user.telegramId).slice(0, 2).toUpperCase();
}

function UserAvatar({ user }: { user: AdminUser }) {
  const src = user.avatar?.match(/^https?:\/\//) ? user.avatar : null;
  return (
    <Avatar>
      {src ? (
        <AvatarImage key={src} src={src} alt={user.name ?? user.telegramId}
          referrerPolicy="no-referrer" />
      ) : null}
      <AvatarFallback>{initials(user)}</AvatarFallback>
    </Avatar>
  );
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [activeSearch, setActiveSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [detailsUserId, setDetailsUserId] = useState<string | null>(null);
  const [detailsName, setDetailsName] = useState("");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [relationUser, setRelationUser] = useState<AdminUser | null>(null);
  const [relationTab, setRelationTab] = useState<"orders" | "manualOrders" | "favourites" | "payments">("orders");
  const [relationData, setRelationData] = useState<AdminUserDetails | null>(null);
  const [relationLoading, setRelationLoading] = useState(false);
  const [relationError, setRelationError] = useState<string | null>(null);
  const [referralUser, setReferralUser] = useState<AdminUser | null>(null);
  const [referrals, setReferrals] = useState<Awaited<ReturnType<typeof getUserReferrals>> | null>(null);
  const [referralsLoading, setReferralsLoading] = useState(false);
  const [referralsError, setReferralsError] = useState<string | null>(null);

  const load = useCallback(async (query: string, pageNum = 1) => {
    setLoading(true); setError(null);
    try {
      const result = await getAllUsersPaginated({
        search: query || undefined,
        page: pageNum,
        pageSize: 50,
      });
      setUsers(result.users as unknown as AdminUser[]);
      setTotal(result.total);
      setTotalPages(result.totalPages);
      setPage(result.page);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load users.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { const t = setTimeout(() => void load(activeSearch, page), 0); return () => clearTimeout(t); }, [load, activeSearch, page]);

  const loadRelation = useCallback(async (userId: string) => {
    setRelationLoading(true); setRelationError(null);
    try { setRelationData(await getUserDetails(userId)); }
    catch (err) { setRelationError(err instanceof Error ? err.message : "Failed to load."); }
    finally { setRelationLoading(false); }
  }, []);

  const openReferrals = async (user: AdminUser) => {
    setReferralUser(user);
    setReferrals(null);
    setReferralsLoading(true);
    setReferralsError(null);
    try { setReferrals(await getUserReferrals(user.id)); }
    catch (err) { setReferralsError(err instanceof Error ? err.message : "Failed to load referrals."); }
    finally { setReferralsLoading(false); }
  };

  const openRelation = (user: AdminUser, tab: typeof relationTab) => {
    setRelationUser(user); setRelationTab(tab); setRelationData(null);
    void loadRelation(user.id);
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setActiveSearch(searchInput.trim());
  };

  return (
    <div className="space-y-6 mx-5 my-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl font-extrabold sm:text-2xl">Users</h1>
          <p className="text-sm text-muted-foreground">
            Every account with all scalar fields. Relations open in dialogs.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load(activeSearch, page)} disabled={loading}>
          <IconRefresh className="size-4" /> Refresh
        </Button>
      </div>

      <form onSubmit={onSubmit} className="flex gap-2">
        <div className="relative flex-1">
          <IconSearch className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={searchInput} onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by name, username, or Telegram ID" className="pl-9" />
        </div>
        <Button type="submit" disabled={loading}>Search</Button>
      </form>

      {loading && (
        <div className="space-y-3">
          <Skeleton className="h-10 w-full" />
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
        </div>
      )}

      {!loading && error && (
        <Empty>
          <EmptyHeader><EmptyTitle>Couldn&apos;t load users</EmptyTitle><EmptyDescription>{error}</EmptyDescription></EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => void load(activeSearch, page)}>
              <IconRefresh className="size-4" /> Retry
            </Button>
          </EmptyContent>
        </Empty>
      )}

      {!loading && !error && users && users.length === 0 && (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No users found</EmptyTitle>
            <EmptyDescription>{activeSearch ? "No accounts match that search." : "No users have signed up yet."}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      {!loading && !error && users && users.length > 0 && (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>avatar</TableHead>
                <TableHead>name</TableHead>
                <TableHead>telegramId</TableHead>
                <TableHead className="text-right">referral balance (ETB)</TableHead>
                <TableHead>username</TableHead>
                <TableHead>phone</TableHead>
                <TableHead>role</TableHead>
                <TableHead>createdAt</TableHead>
                <TableHead>updatedAt</TableHead>
                <TableHead className="text-right">Relations</TableHead>
                <TableHead className="w-24 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((user) => (
                <TableRow key={user.id}>
                  <TableCell><UserAvatar user={user} /></TableCell>
                  <TableCell className="max-w-32 truncate font-medium">{user.name ?? "—"}</TableCell>
                  <TableCell className="font-mono text-xs">
                    <span className="inline-flex items-center gap-1">{user.telegramId}<CopyValue value={user.telegramId} label="Copy Telegram ID" /></span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatPrice(user.balance)}</TableCell>
                  <TableCell className="text-xs">{user.username ? `@${user.username}` : "—"}</TableCell>
                  <TableCell className="text-xs">{user.phone ?? "—"}</TableCell>
                  <TableCell><Badge variant={user.role === "ADMIN" ? "default" : "secondary"}>{user.role}</Badge></TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{new Date(user.createdAt).toLocaleDateString()}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{new Date(user.updatedAt).toLocaleDateString()}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button variant="ghost" size="sm" onClick={() => openRelation(user, "orders")} aria-label={`View ${user._count.orders} orders`}>
                        <IconShoppingCart className="size-4" />{user._count.orders}
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => openRelation(user, "favourites")} aria-label={`View ${user._count.favourites} favourites`}>
                        <IconHeart className="size-4" />{user._count.favourites}
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => openRelation(user, "manualOrders")} aria-label={`View ${user._count.manualOrders} manual orders`}>
                        <IconHandClick className="size-4" />{user._count.manualOrders}
                      </Button>
                      <Button variant="ghost" size="icon-sm" onClick={() => openRelation(user, "payments")} aria-label="View payments">
                        <IconCreditCard className="size-4" />
                      </Button>
                      <Button variant="ghost" size="icon-sm" onClick={() => void openReferrals(user)} aria-label="View referrals" title="View referrals">
                        <IconUsers className="size-4" />
                      </Button>
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <CopyValue value={user.id} label="Copy user ID" />
                      <Button variant="ghost" size="icon-sm"
                        onClick={() => { setDetailsUserId(user.id); setDetailsName(user.name ?? user.username ?? user.telegramId); setDetailsOpen(true); }}
                        aria-label={`View ${user.name ?? user.telegramId}`}>
                        <IconEye className="size-4" />
                      </Button>
                      <DeleteButton
                        label={`user ${user.name ?? user.telegramId}`}
                        description="Deleting a user with orders will be refused by the database. Remove their orders first."
                        onDelete={() => deleteUser(user.id)}
                        onDeleted={() => void load(activeSearch, page)}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {!loading && !error && users && users.length > 0 && (
        <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <p className="text-sm text-muted-foreground">
            Showing {(page - 1) * 50 + 1}–{Math.min(page * 50, total)} of {total} users
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <span className="text-sm tabular-nums">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      <UserDetailsDialog
        userId={detailsUserId ?? ""}
        userName={detailsName}
        open={detailsOpen}
        onOpenChange={(next) => {
          setDetailsOpen(next);
          if (!next) { setDetailsUserId(null); setDetailsName(""); }
        }}
      />
      <RelationDialog<NonNullable<AdminUserDetails["orders"]>[number]>
        open={!!relationUser && relationTab === "orders"}
        onOpenChange={(next) => { if (!next) setRelationUser(null); }}
        title={`Orders · ${relationUser?.name ?? relationUser?.telegramId ?? ""}`}
        description="Every order placed by this user."
        loading={relationLoading}
        error={relationError}
        onRetry={() => relationUser && void loadRelation(relationUser.id)}
        columns={[
          { key: "ref", header: "Reference", render: (r) => r.reference },
          { key: "status", header: "Status", render: (r) => <OrderStatusBadge status={r.status} /> },
          { key: "total", header: "Total ETB", align: "right", render: (r) => formatPrice(r.totalAmountEtb) },
          { key: "created", header: "Created", render: (r) => new Date(r.createdAt).toLocaleDateString() },
        ]}
        rows={relationData?.orders ?? null}
        emptyMessage="This user has no orders."
      />

      <RelationDialog<NonNullable<AdminUserDetails["manualOrders"]>[number]>
        open={!!relationUser && relationTab === "manualOrders"}
        onOpenChange={(next) => { if (!next) setRelationUser(null); }}
        title={`Manual orders · ${relationUser?.name ?? relationUser?.telegramId ?? ""}`}
        description="Manual orders placed by this user."
        loading={relationLoading}
        error={relationError}
        onRetry={() => relationUser && void loadRelation(relationUser.id)}
        columns={[
          { key: "ref", header: "Reference", render: (r) => r.reference },
          { key: "product", header: "Product", render: (r) => r.productName },
          { key: "status", header: "Status", render: (r) => r.status },
          { key: "total", header: "Total ETB", align: "right", render: (r) => formatPrice(r.totalAmountEtb) },
        ]}
        rows={relationData?.manualOrders ?? null}
        emptyMessage="This user has no manual orders."
      />

      <RelationDialog<NonNullable<AdminUserDetails["favourites"]>[number]>
        open={!!relationUser && relationTab === "favourites"}
        onOpenChange={(next) => { if (!next) setRelationUser(null); }}
        title={`Favourites · ${relationUser?.name ?? relationUser?.telegramId ?? ""}`}
        description="Products this user has saved."
        loading={relationLoading}
        error={relationError}
        onRetry={() => relationUser && void loadRelation(relationUser.id)}
        columns={[
          { key: "name", header: "Product", render: (r) => r.product.name },
          { key: "price", header: "Sell ETB", align: "right", render: (r) => formatPrice(r.product.sellPriceEtb) },
          { key: "active", header: "Available", render: (r) => <BooleanBadge active={r.product.isActive && r.product.inStock} label={r.product.isActive && r.product.inStock ? "Yes" : "No"} /> },
        ]}
        rows={relationData?.favourites ?? null}
        emptyMessage="No favourites."
      />

      <RelationDialog<NonNullable<AdminUserDetails["payments"]>[number]>
        open={!!relationUser && relationTab === "payments"}
        onOpenChange={(next) => { if (!next) setRelationUser(null); }}
        title={`Payments · ${relationUser?.name ?? relationUser?.telegramId ?? ""}`}
        description="Every payment linked to this user’s orders."
        loading={relationLoading}
        error={relationError}
        onRetry={() => relationUser && void loadRelation(relationUser.id)}
        columns={[
          { key: "receipt", header: "Receipt", render: (r) => r.receiptReference },
          { key: "status", header: "Status", render: (r) => <PaymentStatusBadge status={r.status} /> },
          { key: "amount", header: "Amount ETB", align: "right", render: (r) => formatPrice(r.amountEtb) },
        ]}
        rows={relationData?.payments ?? null}
        emptyMessage="No payments."
      />

      <RelationDialog<NonNullable<typeof referrals>[number]>
        open={!!referralUser}
        onOpenChange={(next) => { if (!next) { setReferralUser(null); setReferrals(null); } }}
        title={`Referrals · ${referralUser?.name ?? referralUser?.telegramId ?? ""}`}
        description={`All users referred by this account · balance ${formatPrice(referralUser?.balance ?? 0)} ETB`}
        loading={referralsLoading}
        error={referralsError}
        onRetry={() => referralUser && void openReferrals(referralUser)}
        columns={[
          { key: "id", header: "User ID", render: (r) => <span className="inline-flex items-center gap-1 font-mono text-xs">{r.id}<CopyValue value={r.id} label="Copy referred user ID" /></span> },
          { key: "avatar", header: "Avatar", render: (r) => <Avatar className="size-8"><AvatarImage src={r.avatar ?? undefined} alt={r.name ?? "Referred user"} referrerPolicy="no-referrer" /><AvatarFallback>{(r.name ?? r.username ?? r.telegramId).slice(0, 2).toUpperCase()}</AvatarFallback></Avatar> },
          { key: "name", header: "Name", render: (r) => r.name ?? "—" },
          { key: "username", header: "Username", render: (r) => r.username ? `@${r.username}` : "—" },
          { key: "telegram", header: "Telegram ID", render: (r) => <span className="inline-flex items-center gap-1 font-mono text-xs">{r.telegramId}<CopyValue value={r.telegramId} label="Copy Telegram ID" /></span> },
          { key: "joined", header: "Joined", render: (r) => new Date(r.createdAt).toLocaleDateString() },
        ]}
        rows={referrals}
        emptyMessage="This user has not referred anyone."
      />
    </div>
  );
}
