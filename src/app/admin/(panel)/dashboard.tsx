import Link from "next/link";
import type { StaffRole } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { takaEn } from "@/lib/money";
import { Panel, Stat, StatusPill, ago } from "@/components/admin/ui";

function dhakaMidnight(daysAgo = 0) {
  const now = new Date();
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(now);
  const d = new Date(`${ymd}T00:00:00+06:00`);
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d;
}

export async function Dashboard({ role }: { role: StaffRole }) {
  const today = dhakaMidnight();
  const since14 = dhakaMidnight(13);
  // eslint-disable-next-line react-hooks/purity -- server component, rendered per request
  const overdue = new Date(Date.now() - 48 * 3600_000);
  const [todayOrders, toConfirm, toShip, lateHandover, inTransit, deliveredToday, recent, daily, lowStock, topProducts] = await Promise.all([
    db.order.aggregate({ where: { createdAt: { gte: today }, status: { not: "CANCELLED" } }, _count: true, _sum: { total: true } }),
    db.order.count({ where: { status: "PENDING" } }),
    db.order.count({ where: { status: { in: ["CONFIRMED", "PACKED"] } } }),
    db.order.count({ where: { status: { in: ["PENDING", "CONFIRMED", "PACKED", "ON_HOLD"] }, OR: [{ confirmedAt: { lt: overdue } }, { confirmedAt: null, createdAt: { lt: overdue } }] } }),
    db.order.aggregate({ where: { status: { in: ["SHIPPED", "RETURNING"] } }, _count: true, _sum: { codAmount: true } }),
    db.order.aggregate({ where: { deliveredAt: { gte: today }, status: { in: ["DELIVERED", "PARTIAL_DELIVERED"] } }, _count: true, _sum: { codAmount: true } }),
    db.order.findMany({ orderBy: { createdAt: "desc" }, take: 8, select: { number: true, customerName: true, total: true, status: true, createdAt: true, districtName: true } }),
    db.$queryRaw<{ day: string; orders: bigint; revenue: bigint }[]>`
      SELECT to_char(("createdAt" AT TIME ZONE 'Asia/Dhaka')::date, 'YYYY-MM-DD') AS day,
             COUNT(*)::bigint AS orders,
             COALESCE(SUM(total), 0)::bigint AS revenue
      FROM "Order" WHERE "createdAt" >= ${since14} AND status <> 'CANCELLED'
      GROUP BY 1 ORDER BY 1`,
    db.$queryRaw<{ id: number; sku: string; label: string; name: string; available: number; threshold: number }[]>`
      SELECT v.id, v.sku, v.label, p.name, (v."stockOnHand" - v."stockReserved")::int AS available, v."lowStockThreshold" AS threshold
      FROM "Variant" v JOIN "Product" p ON p.id = v."productId"
      WHERE v."isActive" AND p."isActive" AND (v."stockOnHand" - v."stockReserved") <= v."lowStockThreshold"
        AND NOT EXISTS (SELECT 1 FROM "ComboItem" c WHERE c."comboVariantId" = v.id)
      ORDER BY available ASC LIMIT 8`,
    db.orderItem.groupBy({
      by: ["productId", "productName"],
      where: { order: { createdAt: { gte: since14 }, status: { not: "CANCELLED" } } },
      _sum: { quantity: true, lineTotal: true },
      orderBy: { _sum: { lineTotal: "desc" } },
      take: 6,
    }),
  ]);

  const days = Array.from({ length: 14 }, (_, i) => {
    const d = dhakaMidnight(13 - i);
    const key = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(d);
    const row = daily.find((r) => r.day === key);
    return { key, label: d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Dhaka" }), orders: Number(row?.orders ?? 0), revenue: Number(row?.revenue ?? 0) };
  });
  const max = Math.max(1, ...days.map((d) => d.orders));
  const showMoney = role !== "PACKER";

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="To confirm" value={toConfirm} hint="Call and confirm" href="/admin/orders?status=PENDING" tone={toConfirm ? "warn" : undefined} />
        <Stat label="Ready to ship" value={toShip} hint="Confirmed or packed" href="/admin/orders?status=CONFIRMED" />
        <Stat label="Handover overdue" value={lateHandover} hint="Older than 48 hours" href="/admin/orders?status=CONFIRMED" tone={lateHandover ? "warn" : "good"} />
        <Stat label="Today's orders" value={todayOrders._count} hint={showMoney ? takaEn(todayOrders._sum.total ?? 0) : undefined} href="/admin/orders" />
        {showMoney && (
          <>
            <Stat label="With courier" value={inTransit._count} hint={`${takaEn(inTransit._sum.codAmount ?? 0)} COD to collect`} href="/admin/orders?status=SHIPPED" />
            <Stat label="Delivered today" value={deliveredToday._count} hint={takaEn(deliveredToday._sum.codAmount ?? 0)} tone="good" />
          </>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Panel title="Orders, last 14 days">
          <div className="flex h-44 items-end gap-1.5" role="img" aria-label={`Orders per day: ${days.map((d) => `${d.label} ${d.orders}`).join(", ")}`}>
            {days.map((d, i) => (
              <div key={d.key} className="group flex h-full flex-1 flex-col items-center justify-end gap-1">
                <span className="text-[10px] text-muted tabular-nums opacity-0 group-hover:opacity-100">{d.orders}</span>
                <div className={`w-full rounded-t ${i === days.length - 1 ? "bg-orange" : "bg-green"}`} style={{ height: `${(d.orders / max) * 100}%`, minHeight: d.orders ? 4 : 1 }} title={`${d.label}: ${d.orders} orders${showMoney ? `, ${takaEn(d.revenue)}` : ""}`} />
              </div>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-muted">
            <span>{days[0].label}</span>
            <span>Today</span>
          </div>
        </Panel>

        <Panel title="Low stock" actions={<Link href="/admin/inventory?filter=low" className="text-xs text-green hover:underline">Inventory</Link>} bodyClass="">
          {lowStock.length ? (
            <ul className="divide-y divide-line text-sm">
              {lowStock.map((v) => (
                <li key={v.id} className="flex items-center justify-between gap-2 px-4 py-2">
                  <span className="min-w-0">
                    <span className="block truncate">{v.name}</span>
                    <span className="font-mono text-xs text-muted">
                      {v.sku} · {v.label}
                    </span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${v.available <= 0 ? "bg-red-100 text-red-900" : "bg-amber-100 text-amber-900"}`}>{v.available <= 0 ? "Out" : `${v.available} left`}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-4 text-sm text-muted">Everything is above its low-stock level.</p>
          )}
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Latest orders" actions={<Link href="/admin/orders" className="text-xs text-green hover:underline">All orders</Link>} bodyClass="">
          <ul className="divide-y divide-line text-sm">
            {recent.map((o) => (
              <li key={o.number}>
                <Link href={`/admin/orders/${o.number}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-stone-50">
                  <span className="min-w-0 flex-1">
                    <span className="block font-mono text-[13px] font-semibold text-green">{o.number}</span>
                    <span className="block truncate text-xs text-muted">
                      {o.customerName} · {o.districtName} · {ago(o.createdAt)}
                    </span>
                  </span>
                  <StatusPill status={o.status} />
                  <span className="w-20 text-right tabular-nums">{takaEn(o.total)}</span>
                </Link>
              </li>
            ))}
            {!recent.length && <li className="p-4 text-muted">No orders yet.</li>}
          </ul>
        </Panel>
        {showMoney && (
          <Panel title="Top products, last 14 days" bodyClass="">
            <ul className="divide-y divide-line text-sm">
              {topProducts.map((p) => (
                <li key={p.productId} className="flex items-center justify-between gap-2 px-4 py-2.5">
                  <span className="truncate">{p.productName}</span>
                  <span className="shrink-0 text-muted tabular-nums">
                    {p._sum.quantity} sold · <span className="text-ink">{takaEn(p._sum.lineTotal ?? 0)}</span>
                  </span>
                </li>
              ))}
              {!topProducts.length && <li className="p-4 text-muted">No sales yet.</li>}
            </ul>
          </Panel>
        )}
      </div>
    </div>
  );
}
