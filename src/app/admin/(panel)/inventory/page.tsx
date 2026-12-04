import type { Metadata } from "next";
import Link from "next/link";
import { Download, Search, History, Boxes } from "lucide-react";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { takaEn } from "@/lib/money";
import { PageHeader, SEARCH_PARAM, withParams, Stat } from "@/components/admin/ui";
import { adjustStockAction } from "./actions";
import { AdjustDialog } from "./adjust-dialog";
import { inventoryWhere } from "./query";

export const metadata: Metadata = { title: "Inventory" };

const FILTERS = [
  { key: "", label: "All" },
  { key: "low", label: "Low stock" },
  { key: "out", label: "Out of stock" },
  { key: "reserved", label: "Has reservations" },
  { key: "inactive", label: "Not on sale" },
];

export default async function InventoryPage({ searchParams }: PageProps<"/admin/inventory">) {
  const staff = await requireStaff();
  const sp = await searchParams;
  const params = { q: SEARCH_PARAM(sp.q).trim(), filter: SEARCH_PARAM(sp.filter), category: SEARCH_PARAM(sp.category) };
  const [rows, categories] = await Promise.all([
    db.variant.findMany({
      where: inventoryWhere(params),
      include: { product: { select: { id: true, name: true, nameEn: true, isActive: true, images: { take: 1, orderBy: { sortOrder: "asc" } } } }, movements: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } } },
      orderBy: [{ product: { sortOrder: "asc" } }, { productId: "asc" }, { sortOrder: "asc" }],
    }),
    db.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, nameEn: true } }),
  ]);
  const list = rows.filter((v) => {
    const avail = v.stockOnHand - v.stockReserved;
    if (params.filter === "low") return avail <= v.lowStockThreshold;
    if (params.filter === "out") return avail <= 0;
    if (params.filter === "reserved") return v.stockReserved > 0;
    return true;
  });
  const totals = rows.reduce(
    (t, v) => ({ units: t.units + v.stockOnHand, value: t.value + v.stockOnHand * v.price, low: t.low + (v.stockOnHand - v.stockReserved <= v.lowStockThreshold ? 1 : 0), reserved: t.reserved + v.stockReserved }),
    { units: 0, value: 0, low: 0, reserved: 0 },
  );

  return (
    <>
      <PageHeader
        title="Inventory"
        subtitle="Available = on hand − reserved for orders not yet shipped. Every change is recorded."
        actions={
          staff.role !== "PACKER" && (
            <a href={withParams("/admin/inventory/export", params, {})} className="btn-outline text-sm">
              <Download className="size-4" /> Export CSV
            </a>
          )
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Units on hand" value={totals.units.toLocaleString("en-IN")} />
        <Stat label="Reserved" value={totals.reserved} hint="For unshipped orders" />
        <Stat label="Low or out" value={totals.low} tone={totals.low ? "warn" : "good"} href="/admin/inventory?filter=low" />
        {staff.role !== "PACKER" && <Stat label="Stock value (sale price)" value={takaEn(totals.value)} />}
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex gap-1 overflow-x-auto" role="tablist">
          {FILTERS.map((f) => (
            <Link key={f.key} role="tab" aria-selected={params.filter === f.key} href={withParams("/admin/inventory", params, { filter: f.key || undefined })} className={`rounded-lg px-3 py-1.5 text-sm whitespace-nowrap ${params.filter === f.key ? "bg-green text-white" : "hover:bg-black/5"}`}>
              {f.label}
            </Link>
          ))}
        </div>
        <form className="ml-auto flex flex-wrap gap-2" role="search">
          {params.filter && <input type="hidden" name="filter" value={params.filter} />}
          <select name="category" defaultValue={params.category} className="field w-auto py-1.5 text-sm" aria-label="Category">
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nameEn ?? c.name}
              </option>
            ))}
          </select>
          <label className="relative">
            <span className="sr-only">Search</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <input name="q" defaultValue={params.q} placeholder="Product or SKU" className="field w-52 py-1.5 pl-9 text-sm" />
          </label>
          <button className="btn-green py-1.5 text-sm">Go</button>
        </form>
      </div>

      <div className="overflow-x-auto rounded-xl border border-line bg-white">
        {list.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-16 text-center text-muted">
            <Boxes className="size-10 text-kraft" />
            Nothing here.
          </div>
        ) : (
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-line text-xs text-muted">
              <tr>
                <th className="px-4 py-2 font-medium">Product</th>
                <th className="px-3 py-2 font-medium">SKU</th>
                <th className="px-3 py-2 text-right font-medium">On hand</th>
                <th className="px-3 py-2 text-right font-medium">Reserved</th>
                <th className="px-3 py-2 text-right font-medium">Available</th>
                <th className="px-3 py-2 text-right font-medium">Alert at</th>
                <th className="px-3 py-2 font-medium">Last change</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {list.map((v) => {
                const avail = v.stockOnHand - v.stockReserved;
                const tone = avail <= 0 ? "bg-red-100 text-red-900" : avail <= v.lowStockThreshold ? "bg-amber-100 text-amber-900" : "";
                return (
                  <tr key={v.id} className="border-b border-line/70 last:border-0">
                    <td className="px-4 py-2">
                      <span className="flex items-center gap-2.5">
                        <span className="size-9 shrink-0 overflow-hidden rounded bg-cream">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {v.product.images[0] && <img src={v.product.images[0].url} alt="" className="size-full object-cover" />}
                        </span>
                        <span className="min-w-0">
                          <span className="block max-w-64 truncate font-medium">{v.product.name}</span>
                          <span className="text-xs text-muted">{v.label}</span>
                        </span>
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono text-xs">{v.sku}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{v.stockOnHand}</td>
                    <td className="px-3 py-2 text-right text-muted tabular-nums">{v.stockReserved || "—"}</td>
                    <td className="px-3 py-2 text-right">
                      <span className={`inline-block min-w-10 rounded-full px-2 py-0.5 text-center font-semibold tabular-nums ${tone}`}>{avail}</span>
                    </td>
                    <td className="px-3 py-2 text-right text-muted tabular-nums">{v.lowStockThreshold}</td>
                    <td className="px-3 py-2 text-xs text-muted">{v.movements[0] ? v.movements[0].createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Dhaka" }) : "—"}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <AdjustDialog action={adjustStockAction.bind(null, v.id)} label={`${v.product.nameEn ?? v.product.name} · ${v.label}`} onHand={v.stockOnHand} reserved={v.stockReserved} />
                      <Link href={`/admin/inventory/${v.id}`} className="btn-ghost px-2 py-1 text-xs" title="Stock history">
                        <History className="size-3.5" />
                        <span className="sr-only">History</span>
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      <p className="mt-2 text-xs text-muted">Combo packs have no stock of their own; they use the stock of the products inside them.</p>
    </>
  );
}
