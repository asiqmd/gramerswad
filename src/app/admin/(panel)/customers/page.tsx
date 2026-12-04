import type { Metadata } from "next";
import Link from "next/link";
import { Search, Users, Download } from "lucide-react";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import type { Prisma } from "@/generated/prisma/client";
import { takaEn } from "@/lib/money";
import { PageHeader, Pagination, SEARCH_PARAM, Pill, fmtDate } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Customers" };
const PER_PAGE = 40;

export default async function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  const staff = await requireStaff();
  const sp = await searchParams;
  const params = { q: SEARCH_PARAM(sp.q).trim(), filter: SEARCH_PARAM(sp.filter), sort: SEARCH_PARAM(sp.sort) };
  const page = Math.max(1, Number(SEARCH_PARAM(sp.page)) || 1);
  const digits = params.q.replace(/\D/g, "");
  const where: Prisma.CustomerWhereInput = {
    ...(params.q ? { OR: [{ name: { contains: params.q, mode: "insensitive" } }, ...(digits.length >= 3 ? [{ phone: { contains: digits.replace(/^880/, "0") } }] : []), { email: { contains: params.q, mode: "insensitive" } }] } : {}),
    ...(params.filter === "blocked" ? { isBlocked: true } : params.filter === "marketing" ? { marketingOptIn: true } : {}),
  };
  const [total, customers] = await Promise.all([
    db.customer.count({ where }),
    db.customer.findMany({ where, orderBy: params.sort === "orders" ? { orders: { _count: "desc" } } : { createdAt: "desc" }, skip: (page - 1) * PER_PAGE, take: PER_PAGE, include: { _count: { select: { orders: true } } } }),
  ]);
  const ids = customers.map((c) => c.id);
  const stats = ids.length
    ? await db.order.groupBy({ by: ["customerId", "status"], where: { customerId: { in: ids } }, _count: true, _sum: { total: true }, _max: { createdAt: true } })
    : [];
  const statFor = (id: number) => {
    const s = stats.filter((x) => x.customerId === id);
    const delivered = s.filter((x) => x.status === "DELIVERED" || x.status === "PARTIAL_DELIVERED");
    return {
      delivered: delivered.reduce((n, x) => n + x._count, 0),
      failed: s.filter((x) => x.status === "CANCELLED" || x.status === "RETURNED").reduce((n, x) => n + x._count, 0),
      spent: delivered.reduce((n, x) => n + (x._sum.total ?? 0), 0),
      last: s.reduce<Date | null>((d, x) => (x._max.createdAt && (!d || x._max.createdAt > d) ? x._max.createdAt : d), null),
    };
  };

  return (
    <>
      <PageHeader
        title="Customers"
        subtitle={`${total} customer${total === 1 ? "" : "s"} · a customer is created with their first order`}
        actions={
          staff.role !== "PACKER" && (
            <a href="/admin/reports/export?type=customers" className="btn-outline text-sm">
              <Download className="size-4" /> Export CSV
            </a>
          )
        }
      />
      <form className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white p-3" role="search">
        <label className="relative min-w-56 flex-1">
          <span className="sr-only">Search customers</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input name="q" defaultValue={params.q} placeholder="Name, phone or email" className="field py-2 pl-9 text-sm" />
        </label>
        <select name="filter" defaultValue={params.filter} className="field w-auto py-2 text-sm" aria-label="Filter">
          <option value="">Everyone</option>
          <option value="blocked">Blocked</option>
          <option value="marketing">Agreed to offers by SMS</option>
        </select>
        <select name="sort" defaultValue={params.sort} className="field w-auto py-2 text-sm" aria-label="Sort">
          <option value="">Newest</option>
          <option value="orders">Most orders</option>
        </select>
        <button className="btn-green py-2 text-sm">Search</button>
      </form>
      <div className="rounded-xl border border-line bg-white">
        {customers.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-16 text-center text-muted">
            <Users className="size-10 text-kraft" /> No customers found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-line text-xs text-muted">
                <tr>
                  <th className="px-4 py-2 font-medium">Customer</th>
                  <th className="px-3 py-2 text-right font-medium">Orders</th>
                  <th className="px-3 py-2 text-right font-medium">Delivered</th>
                  <th className="px-3 py-2 text-right font-medium">Failed</th>
                  {staff.role !== "PACKER" && <th className="px-3 py-2 text-right font-medium">Spent</th>}
                  <th className="px-3 py-2 font-medium">Last order</th>
                  <th className="px-3 py-2 font-medium" />
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => {
                  const s = statFor(c.id);
                  return (
                    <tr key={c.id} className="border-b border-line/70 last:border-0 hover:bg-stone-50">
                      <td className="px-4 py-2.5">
                        <Link href={`/admin/customers/${c.id}`} className="font-medium hover:text-green">
                          {c.name}
                        </Link>
                        <span className="block font-mono text-xs text-muted">{c.phone}</span>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{c._count.orders}</td>
                      <td className="px-3 py-2.5 text-right text-green tabular-nums">{s.delivered}</td>
                      <td className={`px-3 py-2.5 text-right tabular-nums ${s.failed ? "text-red-700" : "text-muted"}`}>{s.failed}</td>
                      {staff.role !== "PACKER" && <td className="px-3 py-2.5 text-right tabular-nums">{takaEn(s.spent)}</td>}
                      <td className="px-3 py-2.5 text-muted">{fmtDate(s.last, false)}</td>
                      <td className="px-3 py-2.5">
                        <span className="flex gap-1">
                          {c.isBlocked && <Pill tone="red">Blocked</Pill>}
                          {c.phoneVerifiedAt && <Pill tone="green">Verified</Pill>}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination base="/admin/customers" params={params} page={page} pages={Math.ceil(total / PER_PAGE)} total={total} />
      </div>
    </>
  );
}
