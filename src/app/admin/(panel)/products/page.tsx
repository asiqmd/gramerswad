import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Search, Package, Eye, EyeOff } from "lucide-react";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import type { Prisma } from "@/generated/prisma/client";
import { takaEn } from "@/lib/money";
import { availableQty } from "@/lib/inventory";
import { PageHeader, Pagination, SEARCH_PARAM, withParams, Pill } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/forms";
import { toggleProductAction } from "./actions";

export const metadata: Metadata = { title: "Products" };
const PER_PAGE = 30;

export default async function ProductsPage({ searchParams }: PageProps<"/admin/products">) {
  await requireStaff(["OWNER", "MANAGER"]);
  const sp = await searchParams;
  const params = { q: SEARCH_PARAM(sp.q).trim(), category: SEARCH_PARAM(sp.category), status: SEARCH_PARAM(sp.status) };
  const page = Math.max(1, Number(SEARCH_PARAM(sp.page)) || 1);
  const where: Prisma.ProductWhereInput = {
    ...(params.q
      ? {
          OR: [
            { name: { contains: params.q, mode: "insensitive" } },
            { nameEn: { contains: params.q, mode: "insensitive" } },
            { slug: { contains: params.q.toLowerCase() } },
            { variants: { some: { sku: { contains: params.q, mode: "insensitive" } } } },
          ],
        }
      : {}),
    ...(params.category ? { categoryId: Number(params.category) } : {}),
    ...(params.status === "live" ? { isActive: true } : params.status === "hidden" ? { isActive: false } : params.status === "combo" ? { isCombo: true } : {}),
  };
  const [total, products, categories] = await Promise.all([
    db.product.count({ where }),
    db.product.findMany({
      where,
      orderBy: [{ isActive: "desc" }, { sortOrder: "asc" }, { createdAt: "desc" }],
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      include: {
        category: { select: { name: true } },
        images: { take: 1, orderBy: { sortOrder: "asc" } },
        variants: { where: { isActive: true }, orderBy: { sortOrder: "asc" }, include: { comboItems: { include: { componentVariant: { select: { stockOnHand: true, stockReserved: true } } } } } },
      },
    }),
    db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, nameEn: true } }),
  ]);

  return (
    <>
      <PageHeader
        title="Products"
        subtitle={`${total} product${total === 1 ? "" : "s"}`}
        actions={
          <Link href="/admin/products/new" className="btn-green text-sm">
            <Plus className="size-4" /> Add product
          </Link>
        }
      />
      <form className="mb-3 flex flex-wrap items-end gap-2 rounded-xl border border-line bg-white p-3" role="search">
        <label className="relative min-w-56 flex-1">
          <span className="sr-only">Search products</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input name="q" defaultValue={params.q} placeholder="Name or SKU" className="field py-2 pl-9 text-sm" />
        </label>
        <select name="category" defaultValue={params.category} className="field w-auto py-2 text-sm" aria-label="Category">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nameEn ? `${c.nameEn} · ${c.name}` : c.name}
            </option>
          ))}
        </select>
        <select name="status" defaultValue={params.status} className="field w-auto py-2 text-sm" aria-label="Status">
          <option value="">Any status</option>
          <option value="live">Live</option>
          <option value="hidden">Hidden</option>
          <option value="combo">Combos</option>
        </select>
        <button className="btn-green py-2 text-sm">Filter</button>
        {(params.q || params.category || params.status) && (
          <Link href="/admin/products" className="btn-ghost py-2 text-sm">
            Clear
          </Link>
        )}
      </form>

      <div className="rounded-xl border border-line bg-white">
        {products.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-6 py-16 text-center text-muted">
            <Package className="size-10 text-kraft" />
            <p>{params.q || params.category || params.status ? "No products match." : "No products yet."}</p>
            <Link href="/admin/products/new" className="btn-green text-sm">
              Add your first product
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-line text-xs text-muted">
                <tr>
                  <th className="px-4 py-2 font-medium">Product</th>
                  <th className="px-3 py-2 font-medium">Category</th>
                  <th className="px-3 py-2 text-right font-medium">Price</th>
                  <th className="px-3 py-2 text-right font-medium">In stock</th>
                  <th className="px-3 py-2 text-right font-medium">Sold</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {products.map((p) => {
                  const prices = p.variants.map((v) => v.price);
                  const stock = p.variants.reduce((s, v) => s + availableQty(v, v.comboItems), 0);
                  return (
                    <tr key={p.id} className={`border-b border-line/70 last:border-0 ${p.isActive ? "" : "bg-stone-50 text-muted"}`}>
                      <td className="px-4 py-2.5">
                        <Link href={`/admin/products/${p.id}`} className="flex items-center gap-3">
                          <span className="size-11 shrink-0 overflow-hidden rounded-md bg-cream">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            {p.images[0] && <img src={p.images[0].url} alt="" className="size-full object-cover" />}
                          </span>
                          <span className="min-w-0">
                            <span className="block max-w-72 truncate font-medium text-ink hover:text-green">{p.name}</span>
                            <span className="block max-w-72 truncate text-xs text-muted">
                              {p.nameEn ?? p.slug} · {p.variants.length} variant{p.variants.length === 1 ? "" : "s"}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td className="px-3 py-2.5">{p.category.name}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{prices.length ? (Math.min(...prices) === Math.max(...prices) ? takaEn(prices[0]) : `${takaEn(Math.min(...prices))}–${takaEn(Math.max(...prices))}`) : "—"}</td>
                      <td className={`px-3 py-2.5 text-right tabular-nums ${stock === 0 ? "font-medium text-red-700" : ""}`}>{stock}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{p.soldCount}</td>
                      <td className="px-3 py-2.5">
                        <span className="flex flex-wrap gap-1">
                          {p.isActive ? <Pill tone="green">Live</Pill> : <Pill>Hidden</Pill>}
                          {p.isCombo && <Pill tone="violet">Combo</Pill>}
                          {p.isFeatured && <Pill tone="sky">Featured</Pill>}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <ActionButton className="btn-ghost px-2 py-1 text-xs" action={toggleProductAction.bind(null, p.id, "isActive")} title={p.isActive ? "Hide from shop" : "Show in shop"}>
                          {p.isActive ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                          <span className="sr-only">{p.isActive ? "Hide" : "Show"}</span>
                        </ActionButton>
                        {p.isActive && (
                          <a href={`/products/${p.slug}`} target="_blank" rel="noreferrer" className="btn-ghost px-2 py-1 text-xs">
                            View
                          </a>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination base="/admin/products" params={params} page={page} pages={Math.ceil(total / PER_PAGE)} total={total} />
      </div>
      <p className="mt-2 text-xs text-muted">
        Stock is changed in <Link href={withParams("/admin/inventory", {}, {})} className="text-green underline">Inventory</Link>, so every change is recorded.
      </p>
    </>
  );
}
