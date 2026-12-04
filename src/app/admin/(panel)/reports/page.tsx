import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { takaEn } from "@/lib/money";
import { parseRange, dhakaYmd } from "@/lib/admin/range";
import { PageHeader, Panel, Stat, SEARCH_PARAM, withParams } from "@/components/admin/ui";
import { SOURCE_LABEL } from "@/lib/admin/labels";

export const metadata: Metadata = { title: "Reports" };

const PRESETS = [
  { label: "7 days", days: 7 },
  { label: "30 days", days: 30 },
  { label: "90 days", days: 90 },
];

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  await requireStaff(["OWNER", "MANAGER"]);
  const sp = await searchParams;
  const r = parseRange(SEARCH_PARAM(sp.from), SEARCH_PARAM(sp.to));
  const placed = { createdAt: { gte: r.start, lte: r.end } };

  const [byStatus, delivered, daily, products, zones, sources, cancelReasons, courierFees] = await Promise.all([
    db.order.groupBy({ by: ["status"], where: placed, _count: true, _sum: { total: true } }),
    db.order.aggregate({ where: { deliveredAt: { gte: r.start, lte: r.end }, status: { in: ["DELIVERED", "PARTIAL_DELIVERED"] } }, _count: true, _sum: { total: true, deliveryFee: true, discount: true } }),
    db.$queryRaw<{ day: string; placed: bigint; value: bigint; cancelled: bigint }[]>`
      SELECT to_char(("createdAt" AT TIME ZONE 'Asia/Dhaka')::date, 'YYYY-MM-DD') AS day,
        COUNT(*)::bigint AS placed,
        COALESCE(SUM(total) FILTER (WHERE status <> 'CANCELLED'), 0)::bigint AS value,
        COUNT(*) FILTER (WHERE status = 'CANCELLED')::bigint AS cancelled
      FROM "Order" WHERE "createdAt" BETWEEN ${r.start} AND ${r.end}
      GROUP BY 1 ORDER BY 1 DESC`,
    db.orderItem.groupBy({
      by: ["productId", "productName"],
      where: { order: { ...placed, status: { not: "CANCELLED" } } },
      _sum: { quantity: true, lineTotal: true },
      orderBy: { _sum: { lineTotal: "desc" } },
      take: 15,
    }),
    db.order.groupBy({ by: ["zoneName"], where: placed, _count: true, _sum: { total: true } }),
    db.order.groupBy({ by: ["source"], where: placed, _count: true }),
    db.order.groupBy({ by: ["cancelReason"], where: { ...placed, status: "CANCELLED" }, _count: true, orderBy: { _count: { cancelReason: "desc" } } }),
    db.courierShipment.aggregate({ where: { order: { deliveredAt: { gte: r.start, lte: r.end } } }, _sum: { courierFee: true, codCollected: true } }),
  ]);

  const count = (s: string[]) => byStatus.filter((b) => s.includes(b.status)).reduce((n, b) => n + b._count, 0);
  const totalPlaced = byStatus.reduce((n, b) => n + b._count, 0);
  const cancelled = count(["CANCELLED"]);
  const deliveredN = count(["DELIVERED", "PARTIAL_DELIVERED"]);
  const returned = count(["RETURNED", "RETURNING"]);
  const open = count(["PENDING", "CONFIRMED", "PACKED", "ON_HOLD", "SHIPPED"]);
  const finished = deliveredN + returned;
  const placedValue = byStatus.filter((b) => b.status !== "CANCELLED").reduce((n, b) => n + (b._sum.total ?? 0), 0);
  const maxDay = Math.max(1, ...daily.map((d) => Number(d.placed)));
  const params = { from: r.from, to: r.to };

  // eslint-disable-next-line react-hooks/purity -- server component, rendered per request
  const now = Date.now();
  return (
    <>
      <PageHeader
        title="Reports"
        subtitle={`${r.from} to ${r.to} · Bangladesh time`}
        actions={
          <>
            <a href={withParams("/admin/reports/export", params, { type: "orders" })} className="btn-outline text-sm">
              <Download className="size-4" /> Orders CSV
            </a>
            <a href={withParams("/admin/reports/export", params, { type: "items" })} className="btn-outline text-sm">
              <Download className="size-4" /> Items CSV
            </a>
          </>
        }
      />
      <form className="mb-4 flex flex-wrap items-end gap-2 rounded-xl border border-line bg-white p-3">
        {PRESETS.map((p) => (
          <Link key={p.days} href={withParams("/admin/reports", {}, { from: dhakaYmd(new Date(now - (p.days - 1) * 86400_000)), to: dhakaYmd() })} className="btn-ghost py-1.5 text-sm">
            Last {p.label}
          </Link>
        ))}
        <span className="mx-1 h-6 w-px bg-line" />
        <label className="text-xs text-muted">
          From
          <input type="date" name="from" defaultValue={r.from} className="field mt-0.5 py-1.5 text-sm" />
        </label>
        <label className="text-xs text-muted">
          To
          <input type="date" name="to" defaultValue={r.to} className="field mt-0.5 py-1.5 text-sm" />
        </label>
        <button className="btn-green py-2 text-sm">Show</button>
      </form>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Orders placed" value={totalPlaced} hint={`${takaEn(placedValue)} excl. cancelled`} />
        <Stat label="Delivered (in period)" value={delivered._count} hint={`${takaEn(delivered._sum.total ?? 0)} collected`} tone="good" />
        <Stat label="Delivery success" value={pct(deliveredN, finished)} hint={`${deliveredN} delivered · ${returned} returned`} tone={finished && deliveredN / finished < 0.8 ? "warn" : "good"} />
        <Stat label="Cancelled before shipping" value={pct(cancelled, totalPlaced)} hint={`${cancelled} orders · ${open} still open`} tone={totalPlaced && cancelled / totalPlaced > 0.2 ? "warn" : undefined} />
        <Stat label="Average order" value={totalPlaced - cancelled ? takaEn(Math.round(placedValue / (totalPlaced - cancelled))) : "—"} />
        <Stat label="Delivery fees charged" value={takaEn(delivered._sum.deliveryFee ?? 0)} hint="On delivered orders" />
        <Stat label="Discounts given" value={takaEn(delivered._sum.discount ?? 0)} hint="On delivered orders" />
        <Stat label="Courier fees" value={courierFees._sum.courierFee != null ? takaEn(courierFees._sum.courierFee) : "—"} hint="Reported by the courier" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="By day" bodyClass="max-h-[520px] overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white text-xs text-muted">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Day</th>
                <th className="px-3 py-2 text-right font-medium">Orders</th>
                <th className="w-1/3 px-3 py-2" />
                <th className="px-3 py-2 text-right font-medium">Cancelled</th>
                <th className="px-4 py-2 text-right font-medium">Value</th>
              </tr>
            </thead>
            <tbody>
              {daily.map((d) => (
                <tr key={d.day} className="border-t border-line/70">
                  <td className="px-4 py-1.5 whitespace-nowrap">{new Date(`${d.day}T12:00:00+06:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{Number(d.placed)}</td>
                  <td className="px-3 py-1.5">
                    <div className="h-2 rounded-full bg-green" style={{ width: `${(Number(d.placed) / maxDay) * 100}%` }} />
                  </td>
                  <td className="px-3 py-1.5 text-right text-muted tabular-nums">{Number(d.cancelled) || ""}</td>
                  <td className="px-4 py-1.5 text-right tabular-nums">{takaEn(Number(d.value))}</td>
                </tr>
              ))}
              {!daily.length && (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-muted">
                    No orders in this period.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Panel>
        <Panel title="Best-selling products" bodyClass="">
          <ul className="divide-y divide-line text-sm">
            {products.map((p, i) => (
              <li key={p.productId} className="flex items-center gap-3 px-4 py-2">
                <span className="w-5 text-xs text-muted tabular-nums">{i + 1}</span>
                <span className="flex-1 truncate">{p.productName}</span>
                <span className="text-muted tabular-nums">{p._sum.quantity}×</span>
                <span className="w-24 text-right tabular-nums">{takaEn(p._sum.lineTotal ?? 0)}</span>
              </li>
            ))}
            {!products.length && <li className="px-4 py-6 text-center text-muted">No sales.</li>}
          </ul>
        </Panel>
        <Panel title="By delivery zone" bodyClass="">
          <ul className="divide-y divide-line text-sm">
            {zones.map((z) => (
              <li key={z.zoneName} className="flex items-center justify-between px-4 py-2">
                <span>{z.zoneName}</span>
                <span className="text-muted tabular-nums">
                  {z._count} orders · <span className="text-ink">{takaEn(z._sum.total ?? 0)}</span>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
        <div className="grid gap-4 sm:grid-cols-2">
          <Panel title="Where orders came from" bodyClass="">
            <ul className="divide-y divide-line text-sm">
              {sources.map((s) => (
                <li key={s.source} className="flex justify-between px-4 py-2">
                  <span>{SOURCE_LABEL[s.source] ?? s.source}</span>
                  <span className="tabular-nums">
                    {s._count} <span className="text-muted">({pct(s._count, totalPlaced)})</span>
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Why orders were cancelled" bodyClass="">
            <ul className="divide-y divide-line text-sm">
              {cancelReasons.map((c) => (
                <li key={c.cancelReason ?? "none"} className="flex justify-between gap-2 px-4 py-2">
                  <span className="truncate">{c.cancelReason ?? "No reason"}</span>
                  <span className="tabular-nums">{c._count}</span>
                </li>
              ))}
              {!cancelReasons.length && <li className="px-4 py-4 text-muted">None.</li>}
            </ul>
          </Panel>
        </div>
      </div>
    </>
  );
}
