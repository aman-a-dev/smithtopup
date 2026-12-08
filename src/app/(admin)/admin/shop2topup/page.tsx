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
  Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle,
} from "@/components/ui/empty";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { IconRefresh } from "@tabler/icons-react";
import type {
  AccountInfo, BigCategory, Category, SubCategory, OrderItem,
} from "@/lib/shop2topup";
import { formatPrice } from "@/lib/utils";

type ProviderResult<T> = { ok: true; data: T } | { ok: false; error: string };

function fmtUsd(v: string | null | undefined) {
  return v == null ? "—" : `$${Number(v).toFixed(6)}`;
}

export default function Shop2TopupPage() {
  const [account, setAccount] = useState<ProviderResult<AccountInfo> | null>(null);
  const [bigCats, setBigCats] = useState<ProviderResult<{ big_categories: BigCategory[] }> | null>(null);
  const [categories, setCategories] = useState<ProviderResult<{ categories: Category[] }> | null>(null);
  const [subCats, setSubCats] = useState<ProviderResult<{ subcategories: SubCategory[] }> | null>(null);
  const [orders, setOrders] = useState<ProviderResult<{ orders: OrderItem[] }> | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedBigId, setSelectedBigId] = useState<number | null>(null);
  const [selectedCatId, setSelectedCatId] = useState<number | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [a, b, c, s, o] = await Promise.all([
      getShop2TopupAccount(),
      getShop2TopupBigCategories(),
      getShop2TopupCategories(),
      getShop2TopupSubCategories(),
      getShop2TopupOrders({ limit: 20 }),
    ]);
    setAccount(a as ProviderResult<AccountInfo>);
    setBigCats(b as ProviderResult<{ big_categories: BigCategory[] }>);
    setCategories(c as ProviderResult<{ categories: Category[] }>);
    setSubCats(s as ProviderResult<{ subcategories: SubCategory[] }>);
    setOrders(o as ProviderResult<{ orders: OrderItem[] }>);
    setLoading(false);
  }, []);

  useEffect(() => { void loadAll(); }, [loadAll]);

  const filteredCats = selectedBigId && categories?.ok
    ? categories.data.categories.filter((c) => c.big_category_id === selectedBigId)
    : categories?.ok ? categories.data.categories : [];
  const filteredSubs = selectedCatId && subCats?.ok
    ? subCats.data.subcategories.filter((s) => s.category_id === selectedCatId)
    : subCats?.ok ? subCats.data.subcategories : [];

  return (
    <div className="space-y-8 mx-5 my-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-semibold">Shop2Topup</h1>
          <p className="text-sm text-muted-foreground">
            Live provider data from <code className="text-xs">/account</code>,{" "}
            <code className="text-xs">/catalog/*</code> and <code className="text-xs">/orders</code>.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadAll} disabled={loading}>
          <IconRefresh className="size-4" /> Refresh all
        </Button>
      </div>

      {/* Account */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Account</h2>
        {loading ? <Skeleton className="h-20 w-full" /> : null}
        {!loading && account?.ok ? (
          <div className="grid gap-2 rounded-xl border bg-muted/20 p-3 text-sm sm:grid-cols-3">
            <div><span className="text-muted-foreground">Wallet</span><div className="font-medium tabular-nums">{account.data.wallet}</div></div>
            <div><span className="text-muted-foreground">Username</span><div className="font-medium">{account.data.username}</div></div>
            <div>
              <span className="text-muted-foreground">Status</span>
              <div><Badge variant={account.data.enabled ? "default" : "destructive"}>{account.data.enabled ? "Enabled" : "Disabled"}</Badge></div>
            </div>
          </div>
        ) : null}
        {!loading && account && !account.ok ? <p className="text-sm text-destructive">{account.error}</p> : null}
      </section>

      {/* Big categories */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Big categories</h2>
        {loading ? <Skeleton className="h-32 w-full" /> : null}
        {!loading && bigCats?.ok ? (
          <div className="flex flex-wrap gap-2">
            <Button variant={selectedBigId === null ? "default" : "outline"} size="sm" onClick={() => { setSelectedBigId(null); setSelectedCatId(null); }}>
              All
            </Button>
            {bigCats.data.big_categories.map((bc) => (
              <Button key={bc.id} size="sm" variant={selectedBigId === bc.id ? "default" : "outline"}
                onClick={() => { setSelectedBigId(bc.id); setSelectedCatId(null); }}>
                {bc.name} #{bc.id}
              </Button>
            ))}
          </div>
        ) : null}
      </section>

      {/* Categories */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Categories {selectedBigId ? `· bigCategoryId=${selectedBigId}` : ""}</h2>
        {loading ? <Skeleton className="h-40 w-full" /> : null}
        {!loading && categories?.ok ? (
          <div className="flex flex-wrap gap-2">
            <Button variant={selectedCatId === null ? "default" : "outline"} size="sm" onClick={() => setSelectedCatId(null)}>All</Button>
            {filteredCats.map((c) => (
              <Button key={c.id} size="sm" variant={selectedCatId === c.id ? "default" : "outline"}
                onClick={() => setSelectedCatId(c.id)}>
                {c.name} #{c.id}
              </Button>
            ))}
          </div>
        ) : null}
      </section>

      {/* Subcategories */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Subcategories {selectedCatId ? `· categoryId=${selectedCatId}` : ""}</h2>
        {loading ? <Skeleton className="h-48 w-full" /> : null}
        {!loading && subCats?.ok && filteredSubs.length > 0 ? (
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
                {filteredSubs.map((s) => (
                  <TableRow key={s.item_id}>
                    <TableCell className="font-mono text-xs">{s.item_id}</TableCell>
                    <TableCell className="max-w-48 truncate">{s.name}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{s.category_name}</TableCell>
                    <TableCell className="text-right tabular-nums">{fmtUsd(s.price)}</TableCell>
                    <TableCell><Badge variant={s.in_stock ? "default" : "destructive"}>{s.in_stock ? "Yes" : "No"}</Badge></TableCell>
                    <TableCell className="text-xs">{s.product_type}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : null}
        {!loading && subCats && !subCats.ok ? <p className="text-sm text-destructive">{subCats.error}</p> : null}
      </section>

      {/* Orders */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Recent provider orders</h2>
        {loading ? <Skeleton className="h-48 w-full" /> : null}
        {!loading && orders?.ok && orders.data.orders.length > 0 ? (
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
                {orders.data.orders.map((o) => (
                  <TableRow key={o.order_id}>
                    <TableCell className="font-mono text-[10px]">{o.order_id.slice(0, 8)}…</TableCell>
                    <TableCell><Badge variant={o.status === "completed" ? "default" : o.status === "refunded" ? "destructive" : "secondary"}>{o.status}</Badge></TableCell>
                    <TableCell className="max-w-40 truncate text-xs">{o.subcategory_name}</TableCell>
                    <TableCell className="text-right tabular-nums">{o.quantity}</TableCell>
                    <TableCell className="text-right tabular-nums">{fmtUsd(o.charged_amount)}</TableCell>
                    <TableCell className="text-xs">{o.player_name ?? o.player_id}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{new Date(o.created_at).toLocaleString()}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : null}
        {!loading && orders && !orders.ok ? <p className="text-sm text-destructive">{orders.error}</p> : null}
      </section>
    </div>
  );
}