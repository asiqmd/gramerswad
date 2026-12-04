import Link from "next/link";
import { ChevronRight, PackageSearch } from "lucide-react";
import { listProducts, type ListQuery } from "@/lib/catalog";
import { parseSort } from "@/lib/catalog-shared";
import { bnDigits } from "@/lib/bn";
import { ProductGrid } from "./product-card";
import { FilterForm, MobileFilters, SortSelect } from "./listing-controls";

export type SP = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const num = (v: string | undefined) => {
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
};

export function parseListParams(sp: SP) {
  return {
    sort: parseSort(one(sp.sort)),
    min: num(one(sp.min)),
    max: num(one(sp.max)),
    inStock: one(sp.stock) === "1",
    page: Math.min(50, Math.max(1, Number(one(sp.page)) || 1)),
    q: one(sp.q)?.slice(0, 80) ?? "",
  };
}

export async function Listing({
  title,
  description,
  crumbs,
  base,
  query,
  sp,
  subcategories = [],
}: {
  title: string;
  description?: string | null;
  crumbs: { href: string; label: string }[];
  base: string; // path without query
  query: Omit<ListQuery, "sort" | "min" | "max" | "inStock" | "page">;
  sp: SP;
  subcategories?: { slug: string; name: string }[];
}) {
  const f = parseListParams(sp);
  const data = await listProducts({ ...query, sort: f.sort, min: f.min, max: f.max, inStock: f.inStock, page: f.page });
  if (!data) return null;
  const keep: Record<string, string> = { sort: f.sort };
  if (f.q) keep.q = f.q;
  const activeFilters = Number(f.min != null) + Number(f.max != null) + Number(f.inStock);
  const nextParams = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (typeof v === "string") nextParams.set(k, v);
  nextParams.set("page", String(f.page + 1));
  const filters = (
    <FilterForm min={f.min != null ? f.min / 100 : undefined} max={f.max != null ? f.max / 100 : undefined} inStock={f.inStock} range={data.priceRange} keep={keep} />
  );

  return (
    <div className="container-x pt-4 sm:pt-6">
      <nav aria-label="ব্রেডক্রাম্ব" className="mb-3 text-sm text-muted">
        <ol className="flex flex-wrap items-center gap-1">
          <li>
            <Link href="/" className="hover:text-green">
              হোম
            </Link>
          </li>
          {crumbs.map((c) => (
            <li key={c.href} className="flex items-center gap-1">
              <ChevronRight className="size-3.5" aria-hidden />
              <Link href={c.href} className="hover:text-green">
                {c.label}
              </Link>
            </li>
          ))}
        </ol>
      </nav>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-green sm:text-3xl">{title}</h1>
          {description && <p className="mt-1 max-w-2xl text-[15px] text-muted">{description}</p>}
        </div>
        <div className="flex items-center gap-2">
          <MobileFilters active={activeFilters}>{filters}</MobileFilters>
          <SortSelect value={f.sort} />
        </div>
      </div>
      {subcategories.length > 0 && (
        <ul className="scrollbar-none -mx-3 mt-4 flex gap-2 overflow-x-auto px-3">
          {subcategories.map((c) => (
            <li key={c.slug}>
              <Link href={`/collections/${c.slug}`} className="block rounded-full border border-line bg-white px-3.5 py-1.5 text-sm whitespace-nowrap hover:border-green hover:text-green">
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-5 grid gap-6 lg:grid-cols-[220px_1fr]">
        <aside className="hidden lg:block">
          <div className="card sticky top-36 p-4">{filters}</div>
        </aside>
        <div>
          <p className="mb-3 text-sm text-muted" aria-live="polite">
            {bnDigits(data.total)}টি পণ্য
            {activeFilters > 0 && (
              <>
                {" · "}
                <Link href={`${base}${f.q ? `?q=${encodeURIComponent(f.q)}` : ""}`} className="text-green underline">
                  ফিল্টার মুছুন
                </Link>
              </>
            )}
          </p>
          {data.items.length === 0 ? (
            <div className="card flex flex-col items-center gap-3 px-6 py-16 text-center">
              <PackageSearch className="size-12 text-kraft" aria-hidden />
              <p className="text-lg font-semibold">কোনো পণ্য পাওয়া যায়নি</p>
              <p className="text-sm text-muted">অন্য শব্দে খুঁজুন বা ফিল্টার বদলান।</p>
              <Link href="/collections/all" className="btn-green mt-2">
                সব পণ্য দেখুন
              </Link>
            </div>
          ) : (
            <ProductGrid items={data.items} priorityCount={4} />
          )}
          {data.hasMore && (
            <div className="mt-6 text-center">
              <Link href={`${base}?${nextParams}`} scroll={false} className="btn-outline px-8">
                আরও দেখুন
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
