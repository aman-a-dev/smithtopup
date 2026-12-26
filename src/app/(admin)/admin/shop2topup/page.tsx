"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getShop2TopupAccount,
  getShop2TopupBigCategories,
  getShop2TopupCategories,
  getShop2TopupSubCategories,
  getShop2TopupOrders,
} from "@/actions/admin";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { IconRefresh } from "@tabler/icons-react";
import { CopyValue } from "@/components/admin/copy-value";
import type {
  AccountInfo,
  BigCategory,
  Category,
  SubCategory,
  OrderItem,
} from "@/lib/shop2topup";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

function fmtUsd(v: string | null | undefined) {
  return v == null ? "—" : `$${Number(v).toFixed(6)}`;
}

export default function Shop2TopupPage() {
  const [account, setAccount] = useState<Result<AccountInfo> | null>(null);
  const [bigCats, setBigCats] = useState<Result<BigCategory[]> | null>(null);
  const [categories, setCategories] = useState<Result<Category[]> | null>(null);
  const [subCats, setSubCats] = useState<Result<SubCategory[]> | null>(null);
  const [orders, setOrders] = useState<Result<{ orders: OrderItem[] }> | null>(
    null,
  );

  const [loading, setLoading] = useState(true);
  const [topLevelError, setTopLevelError] = useState<string | null>(null);

  const [selectedBigId, setSelectedBigId] = useState<number | null>(null);
  const [selectedCatId, setSelectedCatId] = useState<number | null>(null);
  const [subLoading, setSubLoading] = useState(false);

  // ── initial load: everything except subcategories ─────────────────────
  const loadAll = useCallback(async () => {
    setLoading(true);
    setTopLevelError(null);
    try {
      const results = await Promise.allSettled([
        getShop2TopupAccount(),
        getShop2TopupBigCategories(),
        getShop2TopupCategories(),
        getShop2TopupOrders({ limit: 20 }),
      ]);

      const [a, b, c, o] = results;

      setAccount(
        a.status === "fulfilled"
          ? a.value
          : {
            ok: false,
            error:
              a.reason instanceof Error
                ? a.reason.message
                : "Failed to load account",
          },
      );
      setBigCats(
        b.status === "fulfilled"
          ? b.value
          : {
            ok: false,
            error:
              b.reason instanceof Error
                ? b.reason.message
                : "Failed to load big categories",
          },
      );
      setCategories(
        c.status === "fulfilled"
          ? c.value
          : {
            ok: false,
            error:
              c.reason instanceof Error
                ? c.reason.message
                : "Failed to load categories",
          },
      );
      setOrders(
        o.status === "fulfilled"
          ? o.value
          : {
            ok: false,
            error:
              o.reason instanceof Error
                ? o.reason.message
                : "Failed to load orders",
          },
      );
    } catch (err) {
      // Defensive: Promise.allSettled shouldn't throw, but if something
      // catastrophically fails we still release the loading state.
      setTopLevelError(
        err instanceof Error
          ? err.message
          : "Something went wrong loading Shop2Topup.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // ── subcategories: fetch only when a category is selected ─────────────
  useEffect(() => {
    if (selectedCatId == null) {
      setSubCats(null);
      setSubLoading(false);
      return;
    }
    let cancelled = false;
    setSubLoading(true);
    void getShop2TopupSubCategories(selectedCatId)
      .then((res) => {
        if (!cancelled) setSubCats(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setSubCats({
            ok: false,
            error:
              err instanceof Error
                ? err.message
                : "Failed to load subcategories",
          });
        }
      })
      .finally(() => {
        if (!cancelled) setSubLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCatId]);

  // ── defensive derived values (the crash fix) ──────────────────────────
  const bigCatList: BigCategory[] = bigCats?.ok ? (bigCats.data ?? []) : [];

  const catList: Category[] = categories?.ok ? (categories.data ?? []) : [];

  const filteredCats: Category[] =
    selectedBigId != null
      ? catList.filter((c) => c.big_category_id === selectedBigId)
      : catList;

  const subCatList: SubCategory[] = subCats?.ok ? (subCats.data ?? []) : [];

  const orderList: OrderItem[] = orders?.ok
    ? (orders.data?.orders ?? [])
    : [];

  const showSubs = selectedCatId != null;

  return (
    <div className="space-y-8 mx-5 my-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl font-extrabold sm:text-2xl">Shop2Topup</h1>
          <p className="text-sm text-muted-foreground">
            Live provider data from <code className="text-xs">/account</code>,{" "}
            <code className="text-xs">/catalog/*</code> and{" "}
            <code className="text-xs">/orders</code>.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={loadAll}
          disabled={loading}
        >
          <IconRefresh className="size-4" /> Refresh all
        </Button>
      </div>

      {topLevelError ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Couldn&apos;t load Shop2Topup</EmptyTitle>
            <EmptyDescription>{topLevelError}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" size="sm" onClick={loadAll}>
              <IconRefresh className="size-4" /> Retry
            </Button>
          </EmptyContent>
        </Empty>
      ) : null}

      {/* Account */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Account</h2>
        {loading ? <Skeleton className="h-20 w-full" /> : null}
        {!loading && account?.ok ? (
          <div className="grid gap-2 rounded-xl border bg-muted/20 p-3 text-sm sm:grid-cols-3">
            <div>
              <span className="text-muted-foreground">Wallet</span>
              <div className="font-medium tabular-nums">
                {account.data.wallet}
              </div>
            </div>
            <div>
              <span className="text-muted-foreground">Email</span>
              <div className="font-medium">{account.data.email ?? account.data.username ?? "—"}</div>
            </div>
            <div>
              <span className="text-muted-foreground">Status</span>
              <div>
                <Badge
                  variant={account.data.enabled === false ? "destructive" : "default"}
                >
                  {account.data.enabled === false ? "Disabled" : "Enabled"}
                </Badge>
              </div>
            </div>
          </div>
        ) : null}
        {!loading && account && !account.ok ? (
          <p className="text-sm text-destructive">{account.error}</p>
        ) : null}
      </section>
      {/* Orders */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Recent provider orders</h2>
        {loading ? <Skeleton className="h-48 w-full" /> : null}
        {!loading && orders?.ok && orderList.length > 0 ? (
          <div className="overflow-x-auto rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>order_id</TableHead>
                  <TableHead>status</TableHead>
                  <TableHead>subcategory</TableHead>
                  <TableHead className="text-right">qty</TableHead>
                  <TableHead className="text-right">charged</TableHead>
                  <TableHead>player</TableHead>
                  <TableHead>created_at</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orderList.map((o) => (
                  <TableRow key={o.order_id}>
                    <TableCell className="font-mono text-[10px]">
                      <span className="inline-flex items-center gap-1">{o.order_id.slice(0, 8)}…<CopyValue value={o.order_id} label="Copy provider order ID" /></span>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          o.status === "completed"
                            ? "default"
                            : o.status === "refunded"
                              ? "destructive"
                              : "secondary"
                        }
                      >
                        {o.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-40 truncate text-xs">
                      {o.subcategory_name}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {o.quantity}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {fmtUsd(o.charged_amount)}
                    </TableCell>
                    <TableCell className="text-xs">
                      <span className="inline-flex items-center gap-1">{o.player_name ?? o.player_id ?? "—"}{o.player_id ? <CopyValue value={o.player_id} label="Copy player ID" /> : null}</span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {new Date(o.created_at).toLocaleString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : null}
        {!loading && orders?.ok && orderList.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No provider orders yet.
          </p>
        ) : null}
        {!loading && orders && !orders.ok ? (
          <p className="text-sm text-destructive">{orders.error}</p>
        ) : null}
      </section>

      {/* Big categories */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Big categories</h2>
        {loading ? <Skeleton className="h-16 w-full" /> : null}
        {!loading && bigCats?.ok ? (
          bigCatList.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              <Button
                variant={selectedBigId === null ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  setSelectedBigId(null);
                  setSelectedCatId(null);
                }}
              >
                All
              </Button>
              {bigCatList.map((bc) => (
                <Button
                  key={bc.id}
                  size="sm"
                  variant={selectedBigId === bc.id ? "default" : "outline"}
                  onClick={() => {
                    setSelectedBigId(bc.id);
                    setSelectedCatId(null);
                  }}
                >
                  {bc.name} #{bc.id}<CopyValue value={bc.id} label="Copy big category ID" />
                </Button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Provider returned no big categories.
            </p>
          )
        ) : null}
        {!loading && bigCats && !bigCats.ok ? (
          <p className="text-sm text-destructive">{bigCats.error}</p>
        ) : null}
      </section>

      {/* Categories */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">
          Categories{" "}
          {selectedBigId != null ? `· bigCategoryId=${selectedBigId}` : ""}
        </h2>
        {loading ? <Skeleton className="h-16 w-full" /> : null}
        {!loading && categories?.ok ? (
          filteredCats.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              <Button
                variant={selectedCatId === null ? "default" : "outline"}
                size="sm"
                onClick={() => setSelectedCatId(null)}
              >
                All
              </Button>
              {filteredCats.map((c) => (
                <Button
                  key={c.id}
                  size="sm"
                  variant={selectedCatId === c.id ? "default" : "outline"}
                  onClick={() => setSelectedCatId(c.id)}
                >
                  {c.name} #{c.id}<CopyValue value={c.id} label="Copy category ID" />
                </Button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {selectedBigId != null
                ? "This big category has no categories."
                : "Provider returned no categories."}
            </p>
          )
        ) : null}
        {!loading && categories && !categories.ok ? (
          <p className="text-sm text-destructive">{categories.error}</p>
        ) : null}
      </section>

      {/* Subcategories — only shown after a category is picked */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">
          Subcategories{" "}
          {selectedCatId != null ? `· categoryId=${selectedCatId}` : ""}
        </h2>
        {!showSubs ? (
          <p className="text-xs text-muted-foreground">
            Pick a category above to load its subcategories.
          </p>
        ) : null}
        {showSubs && subLoading ? <Skeleton className="h-48 w-full" /> : null}
        {showSubs && !subLoading && subCats?.ok && subCatList.length > 0 ? (
          <div className="overflow-x-auto rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>item_id</TableHead>
                  <TableHead>name</TableHead>
                  <TableHead>category</TableHead>
                  <TableHead className="text-right">price</TableHead>
                  <TableHead>in_stock</TableHead>
                  <TableHead>product_type</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {subCatList.map((s) => (
                  <TableRow key={s.item_id}>
                    <TableCell className="font-mono text-xs">
                      <span className="inline-flex items-center gap-1">{s.item_id}<CopyValue value={s.item_id} label="Copy item ID" /></span>
                    </TableCell>
                    <TableCell className="max-w-48 truncate">
                      {s.name}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {s.category_name}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {fmtUsd(s.price)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={s.in_stock ? "default" : "destructive"}>
                        {s.in_stock ? "Yes" : "No"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">{s.product_type}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : null}
        {showSubs && !subLoading && subCats?.ok && subCatList.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            This category has no subcategories.
          </p>
        ) : null}
        {showSubs && !subLoading && subCats && !subCats.ok ? (
          <p className="text-sm text-destructive">{subCats.error}</p>
        ) : null}
      </section>
    </div>
  );
}