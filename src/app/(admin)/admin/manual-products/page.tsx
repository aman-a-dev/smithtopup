"use client";

import { useCallback, useEffect, useState } from "react";
import { IconPencil, IconPlus, IconRefresh, IconTrash } from "@tabler/icons-react";
import {
  createManualProduct, deleteManualProduct, getAdminManualProducts, updateManualProduct,
} from "@/actions/admin";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { formatPrice } from "@/lib/utils";

type ManualRow = {
  id: string; name: string; description?: string | null; imageUrl?: string | null;
  priceEtb: number | string; isActive: boolean; sortOrder: number; icon?: string | null; emojiId?: string | null;
  requiresEmail: boolean; requiresUsername: boolean; requiresPassword: boolean;
  isCategory: boolean; parentId?: string | null;
  parent?: { id: string; name: string } | null;
  _count?: { children: number; orders: number };
};

type FormState = {
  name: string; description: string; imageUrl: string; priceEtb: string; isActive: boolean;
  sortOrder: string; icon: string; emojiId: string;
  requiresEmail: boolean; requiresUsername: boolean; requiresPassword: boolean;
  isCategory: boolean; parentId: string;
};

const emptyForm: FormState = {
  name: "", description: "", imageUrl: "", priceEtb: "", isActive: true, sortOrder: "0",
  icon: "", emojiId: "", requiresEmail: false, requiresUsername: true, requiresPassword: true,
  isCategory: false, parentId: "",
};

export default function ManualProductsPage() {
  const [rows, setRows] = useState<ManualRow[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<ManualRow | "new" | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try { setRows(await getAdminManualProducts() as unknown as ManualRow[]); }
    catch (e) { setError(e instanceof Error ? e.message : "Failed to load manual products."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  const categories = (rows ?? []).filter((r) => r.isCategory);

  function openNew() {
    setForm(emptyForm); setFormError(null); setEditing("new");
  }
  function openEdit(row: ManualRow) {
    setForm({
      name: row.name, description: row.description ?? "", imageUrl: row.imageUrl ?? "",
      priceEtb: String(row.priceEtb), isActive: row.isActive, sortOrder: String(row.sortOrder),
      icon: row.icon ?? "", emojiId: row.emojiId ?? "",
      requiresEmail: row.requiresEmail, requiresUsername: row.requiresUsername, requiresPassword: row.requiresPassword,
      isCategory: row.isCategory, parentId: row.parentId ?? "",
    });
    setFormError(null); setEditing(row);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault(); setFormError(null); setSaving(true);
    const payload = {
      name: form.name.trim(), description: form.description.trim() || undefined,
      imageUrl: form.imageUrl.trim() || undefined, priceEtb: Number(form.priceEtb),
      isActive: form.isActive, sortOrder: Number(form.sortOrder || 0),
      icon: form.icon.trim() || undefined, emojiId: form.emojiId.trim() || undefined,
      requiresEmail: form.requiresEmail, requiresUsername: form.requiresUsername, requiresPassword: form.requiresPassword,
      isCategory: form.isCategory, parentId: form.parentId || null,
    };
    try {
      const result = editing === "new"
        ? await createManualProduct(payload)
        : await updateManualProduct({ id: (editing as ManualRow).id, ...payload });
      if (!result.ok) { setFormError(result.error); return; }
      toast.add({ type: "success", title: editing === "new" ? "Manual product created" : "Manual product updated" });
      setEditing(null);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Something went wrong.");
    } finally { setSaving(false); }
  }

  async function remove(row: ManualRow) {
    if (!confirm(`Delete "${row.name}"? This cannot be undone.`)) return;
    setDeletingId(row.id);
    try {
      const r = await deleteManualProduct(row.id);
      if (!r.ok) toast.add({ type: "error", title: "Couldn't delete", description: r.error });
      else { toast.add({ type: "success", title: "Deleted" }); await load(); }
    } catch (err) { toast.add({ type: "error", title: "Couldn't delete", description: err instanceof Error ? err.message : "Something went wrong." }); }
    finally { setDeletingId(null); }
  }

  return (
    <div className="space-y-6 mx-5 my-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl font-extrabold sm:text-2xl">Manual products</h1>
          <p className="text-sm text-muted-foreground">Manually-fulfilled products and their categories. Customers see active ones on the web and in the bot.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}><IconRefresh className="size-4" /> Refresh</Button>
          <Button size="sm" onClick={openNew}><IconPlus className="size-4" /> New product</Button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3" aria-hidden>{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
      ) : error ? (
        <p className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive" role="alert">{error}</p>
      ) : !rows || rows.length === 0 ? (
        <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No manual products yet. Create a category first, then products under it.</div>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead><TableHead>Type</TableHead><TableHead>Parent</TableHead>
                <TableHead className="text-right">Price ETB</TableHead><TableHead>Needs</TableHead>
                <TableHead>Active</TableHead><TableHead className="text-right">Orders</TableHead>
                <TableHead className="w-24 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium"><span className="inline-flex max-w-56 items-center gap-2 truncate">{r.icon ? <span>{r.icon}</span> : null}<span className="truncate">{r.name}</span></span></TableCell>
                  <TableCell>{r.isCategory ? <Badge variant="secondary">Category</Badge> : <Badge>Product</Badge>}</TableCell>
                  <TableCell className="text-muted-foreground">{r.parent?.name ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.isCategory ? "—" : formatPrice(r.priceEtb)}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{r.isCategory ? "—" : [r.requiresEmail ? "Email" : null, r.requiresUsername ? "Username" : null, r.requiresPassword ? "Password" : null].filter(Boolean).join(", ") || "—"}</TableCell>
                  <TableCell>{r.isActive ? <Badge>Active</Badge> : <Badge variant="secondary">Inactive</Badge>}</TableCell>
                  <TableCell className="text-right tabular-nums">{r._count?.orders ?? 0}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button variant="ghost" size="icon-sm" onClick={() => openEdit(r)} aria-label={`Edit ${r.name}`}><IconPencil className="size-4" /></Button>
                      <Button variant="ghost" size="icon-sm" onClick={() => void remove(r)} disabled={deletingId === r.id} aria-label={`Delete ${r.name}`}><IconTrash className="size-4" /></Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={editing !== null} onOpenChange={(o) => { if (!o && !saving) setEditing(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "New manual product" : "Edit manual product"}</DialogTitle>
            <DialogDescription>Categories group products; products are what customers buy and you fulfil manually.</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void save(e)} className="space-y-3">
            <div className="space-y-1.5"><label htmlFor="mp-name" className="text-xs font-medium text-muted-foreground">Name *</label><Input id="mp-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
            <div className="space-y-1.5"><label htmlFor="mp-desc" className="text-xs font-medium text-muted-foreground">Description</label><Input id="mp-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5"><label htmlFor="mp-price" className="text-xs font-medium text-muted-foreground">Price ETB *</label><Input id="mp-price" type="number" min="0" step="0.01" value={form.priceEtb} onChange={(e) => setForm({ ...form, priceEtb: e.target.value })} required={!form.isCategory} /></div>
              <div className="space-y-1.5"><label htmlFor="mp-sort" className="text-xs font-medium text-muted-foreground">Sort order</label><Input id="mp-sort" type="number" min="0" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} /></div>
            </div>
            <div className="space-y-1.5"><label htmlFor="mp-img" className="text-xs font-medium text-muted-foreground">Image URL</label><Input id="mp-img" value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} placeholder="https://…" /></div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5"><label htmlFor="mp-icon" className="text-xs font-medium text-muted-foreground">Icon (emoji)</label><Input id="mp-icon" value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} placeholder="🎬" /></div>
              <div className="space-y-1.5"><label htmlFor="mp-emoji" className="text-xs font-medium text-muted-foreground">Premium emoji ID (bot)</label><Input id="mp-emoji" value={form.emojiId} onChange={(e) => setForm({ ...form, emojiId: e.target.value })} /></div>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="mp-parent" className="text-xs font-medium text-muted-foreground">Parent category</label>
              <select id="mp-parent" value={form.parentId} onChange={(e) => setForm({ ...form, parentId: e.target.value })} className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm">
                <option value="">— None (root) —</option>
                {categories.filter((c) => !editing || editing === "new" || typeof editing === "string" || c.id !== editing.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {([
                ["isCategory", "Is category", "Grouping only, not sellable"],
                ["isActive", "Active", "Visible to customers"],
                ["requiresEmail", "Needs email", "Ask buyer for email"],
                ["requiresUsername", "Needs username", "Ask buyer for username"],
                ["requiresPassword", "Needs password", "Ask buyer for password"],
              ] as const).map(([key, label, hint]) => (
                <label key={key} className="flex cursor-pointer items-start gap-2 rounded-md border p-2.5 text-sm">
                  <Checkbox checked={form[key]} onCheckedChange={(c) => setForm({ ...form, [key]: c === true })} />
                  <span><span className="block font-medium leading-tight">{label}</span><span className="block text-[11px] text-muted-foreground">{hint}</span></span>
                </label>
              ))}
            </div>
            {formError ? <p className="text-sm text-destructive" role="alert">{formError}</p> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(null)} disabled={saving}>Cancel</Button>
              <Button type="submit" disabled={saving || !form.name.trim()}>{saving ? "Saving…" : "Save"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
