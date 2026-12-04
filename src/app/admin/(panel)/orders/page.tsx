import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import type { Prisma } from "@/generated/prisma/client";
import type { OrderStatus } from "@/generated/prisma/enums";
import { PageHeader, Pagination, SEARCH_PARAM, withParams } from "@/components/admin/ui";
import { OrdersTable, type OrderRow } from "./orders-table";

export const metadata: Metadata = { title: "Orders" };

const TABS: { key: string; label: string; statuses?: OrderStatus[] }[] = [
  { key: "", label: "All" },
  { key: "PENDING", label: "To confirm", statuses: ["PENDING"] },
  { key: "CONFIRMED", label: "Confirmed", statuses: ["CONFIRMED"] },
  { key: "PACKED", label: "Packed", statuses: ["PACKED"] },
  { key: "ON_HOLD", label: "On hold", statuses: ["ON_HOLD"] },
  { key: "SHIPPED", label: "With courier", statuses: ["SHIPPED"] },
  { key: "DELIVERED", label: "Delivered", statuses: ["DELIVERED", "PARTIAL_DELIVERED"] },
  { key: "RETURNS", label: "Returns", statuses: ["RETURNING", "RETURNED"] },
  { key: "CANCELLED", label: "Cancelled", statuses: ["CANCELLED"] },
];

const PER_PAGE = 50;

function dhakaStart(date: string, endOfDay = false): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const d = new Date(`${date}T${endOfDay ? "23:59:59.999" : "00:00:00"}+06:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export default async function OrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  await requireStaff();
  const sp = await searchParams;
  const params = {
    status: SEARCH_PARAM(sp.status),
    q: SEARCH_PARAM(sp.q).trim(),
    from: SEARCH_PARAM(sp.from),
    to: SEARCH_PARAM(sp.to),
    zone: SEARCH_PARAM(sp.zone),
    risk: SEARCH_PARAM(sp.risk),
    source: SEARCH_PARAM(sp.source),
  };
  const page = Math.max(1, Number.parseInt(SEARCH_PARAM(sp.page), 10) || 1);
  const tab = TABS.find((t) => t.key === params.status) ?? TABS[0];

  const base: Prisma.OrderWhereInput = {};
  if (params.q) {
    const q = params.q;
    const digits = q.replace(/[^0-9]/g, "");
    base.OR = [
      { number: { contains: q.toUpperCase() } },
      { customerName: { contains: q, mode: "insensitive" } },
      ...(digits.length >= 4 ? [{ customerPhone: { contains: digits.replace(/^880/, "0") } }] : []),
      { shipment: { trackingCode: { contains: q } } },
    ];
  }
  const from = dhakaStart(params.from);
  const to = dhakaStart(params.to, true);
  if (from || to) base.createdAt = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) };
  if (params.zone) base.zoneId = Number(params.zone) || undefined;
  if (params.risk === "1") base.riskFlags = { isEmpty: false };
  if (params.source) base.source = params.source;

  const where: Prisma.OrderWhereInput = tab.statuses ? { ...base, status: { in: tab.statuses } } : base;

  const [grouped, total, orders, zones] = await Promise.all([
    db.order.groupBy({ by: ["status"], where: base, _count: true }),
    db.order.count({ where }),
    db.order.findMany({
      where,
      orderBy: { createdAt: tab.key === "PENDING" ? "asc" : "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      include: { shipment: { select: { trackingCode: true, rawStatus: true } }, _count: { select: { items: true } } },
    }),
    db.deliveryZone.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
  ]);
  const countFor = (t: (typeof TABS)[number]) => grouped.filter((g) => !t.statuses || t.statuses.includes(g.status)).reduce((n, g) => n + g._count, 0);

  const rows: OrderRow[] = orders.map((o) => ({
    id: o.id,
    number: o.number,
    status: o.status,
    createdAt: o.createdAt.toISOString(),
    handoverFrom: (o.confirmedAt ?? o.createdAt).toISOString(),
    name: o.customerName,
    phone: o.customerPhone,
    area: [o.thanaName, o.districtName].filter(Boolean).join(", "),
    zone: o.zoneName,
    items: o._count.items,
    total: o.total,
    risk: o.riskFlags,
    source: o.source,
    tracking: o.shipment?.trackingCode ?? null,
    courierStatus: o.shipment?.rawStatus ?? null,
  }));

  const filtered = !!(params.q || params.from || params.to || params.zone || params.risk || params.source);

  return (
    <>
      <PageHeader
        title="Orders"
        subtitle="Confirm by phone, pack, then book the courier. Every change is logged."
        actions={
          <Link href="/admin/orders/new" className="btn-green text-sm">
            <Plus className="size-4" /> New order
          </Link>
        }
      />

      <div className="scrollbar-none -mx-3 mb-3 flex gap-1 overflow-x-auto px-3 sm:mx-0 sm:px-0" role="tablist" aria-label="Order status">
        {TABS.map((t) => {
          const n = countFor(t);
          const on = t.key === tab.key;
          return (
            <Link
              key={t.key}
              role="tab"
              aria-selected={on}
              href={withParams("/admin/orders", { ...params, page: undefined }, { status: t.key || undefined })}
              className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm whitespace-nowrap transition ${on ? "bg-green text-white" : "text-ink hover:bg-black/5"}`}
            >
              {t.label}
              <span className={`rounded-full px-1.5 text-xs tabular-nums ${on ? "bg-white/20" : t.key === "PENDING" && n > 0 ? "bg-amber-200 text-amber-900" : "bg-stone-200/70 text-muted"}`}>{n}</span>
            </Link>
          );
        })}
      </div>

      <form className="mb-3 flex flex-wrap items-end gap-2 rounded-xl border border-line bg-white p-3" role="search">
        {params.status && <input type="hidden" name="status" value={params.status} />}
        <label className="relative min-w-56 flex-1">
          <span className="sr-only">Search orders</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input name="q" defaultValue={params.q} placeholder="Order no., phone, name or tracking code" className="field py-2 pl-9 text-sm" />
        </label>
        <label className="text-xs text-muted">
          From
          <input type="date" name="from" defaultValue={params.from} className="field mt-0.5 py-1.5 text-sm" />
        </label>
        <label className="text-xs text-muted">
          To
          <input type="date" name="to" defaultValue={params.to} className="field mt-0.5 py-1.5 text-sm" />
        </label>
        <label className="text-xs text-muted">
          Zone
          <select name="zone" defaultValue={params.zone} className="field mt-0.5 py-1.5 text-sm">
            <option value="">All zones</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-muted">
          Source
          <select name="source" defaultValue={params.source} className="field mt-0.5 py-1.5 text-sm">
            <option value="">Any</option>
            <option value="web">Website</option>
            <option value="admin">Staff (phone)</option>
            <option value="abandoned">Recovered cart</option>
            <option value="landing">Landing page</option>
          </select>
        </label>
        <label className="flex items-center gap-2 self-center pt-4 text-sm">
          <input type="checkbox" name="risk" value="1" defaultChecked={params.risk === "1"} className="size-4 accent-green" /> Flagged only
        </label>
        <button className="btn-green py-2 text-sm">Apply</button>
        {filtered && (
          <Link href={withParams("/admin/orders", {}, { status: params.status || undefined })} className="btn-ghost py-2 text-sm">
            Clear
          </Link>
        )}
      </form>

      <div className="rounded-xl border border-line bg-white">
        <OrdersTable rows={rows} tab={tab.key} emptyText={filtered ? "No orders match these filters." : tab.key ? `No ${tab.label.toLowerCase()} orders.` : "No orders yet."} />
        <Pagination base="/admin/orders" params={params} page={page} pages={Math.ceil(total / PER_PAGE)} total={total} />
      </div>
      {tab.key === "PENDING" && <p className="mt-2 text-xs text-muted">Oldest first, so nobody waits too long for the confirmation call.</p>}
    </>
  );
}
