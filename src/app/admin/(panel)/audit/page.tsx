import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { PageHeader, Pagination, SEARCH_PARAM, fmtDate } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Activity log" };
const PER_PAGE = 60;

function link(entity: string, id: string | null) {
  if (!id) return null;
  if (entity === "Order") return `/admin/orders?q=`;
  if (entity === "Product") return `/admin/products/${id}`;
  if (entity === "Customer" && /^\d+$/.test(id)) return `/admin/customers/${id}`;
  return null;
}

export default async function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  await requireStaff(["OWNER"]);
  const sp = await searchParams;
  const entity = SEARCH_PARAM(sp.entity);
  const staffId = Number(SEARCH_PARAM(sp.staff)) || undefined;
  const page = Math.max(1, Number(SEARCH_PARAM(sp.page)) || 1);
  const where = { ...(entity ? { entity } : {}), ...(staffId ? { staffId } : {}) };
  const [total, rows, entities, staff] = await Promise.all([
    db.auditLog.count({ where }),
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PER_PAGE, take: PER_PAGE, include: { staff: { select: { name: true } } } }),
    db.auditLog.groupBy({ by: ["entity"], _count: true, orderBy: { entity: "asc" } }),
    db.staffUser.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const orderIds = rows.filter((r) => r.entity === "Order" && r.entityId).map((r) => Number(r.entityId));
  const orders = orderIds.length ? await db.order.findMany({ where: { id: { in: orderIds } }, select: { id: true, number: true } }) : [];

  return (
    <>
      <PageHeader title="Activity log" subtitle="Every staff action and sign-in. Kept for record keeping; it can't be edited." />
      <form className="mb-3 flex flex-wrap gap-2">
        <select name="entity" defaultValue={entity} className="field w-auto py-1.5 text-sm" aria-label="Area">
          <option value="">Everything</option>
          {entities.map((e) => (
            <option key={e.entity} value={e.entity}>
              {e.entity} ({e._count})
            </option>
          ))}
        </select>
        <select name="staff" defaultValue={staffId ?? ""} className="field w-auto py-1.5 text-sm" aria-label="Staff">
          <option value="">Anyone</option>
          {staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <button className="btn-green py-1.5 text-sm">Filter</button>
      </form>
      <div className="overflow-x-auto rounded-xl border border-line bg-white">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-line text-xs text-muted">
            <tr>
              <th className="px-4 py-2 font-medium">When</th>
              <th className="px-3 py-2 font-medium">Who</th>
              <th className="px-3 py-2 font-medium">Action</th>
              <th className="px-3 py-2 font-medium">On</th>
              <th className="px-3 py-2 font-medium">IP</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const order = r.entity === "Order" ? orders.find((o) => String(o.id) === r.entityId) : null;
              const href = order ? `/admin/orders/${order.number}` : link(r.entity, r.entityId);
              return (
                <tr key={r.id} className="border-b border-line/70 last:border-0">
                  <td className="px-4 py-2 whitespace-nowrap text-muted">{fmtDate(r.createdAt)}</td>
                  <td className="px-3 py-2">{r.staff?.name ?? <span className="text-muted">system</span>}</td>
                  <td className="px-3 py-2 font-mono text-xs">{r.action}</td>
                  <td className="px-3 py-2">
                    {href && (order || r.entity !== "Order") ? (
                      <Link href={href} className="text-green hover:underline">
                        {order?.number ?? `${r.entity} ${r.entityId}`}
                      </Link>
                    ) : (
                      <span className="text-muted">
                        {r.entity} {r.entityId}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-muted">{r.ip ?? ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <Pagination base="/admin/audit" params={{ entity, staff: staffId ? String(staffId) : undefined }} page={page} pages={Math.ceil(total / PER_PAGE)} total={total} />
      </div>
    </>
  );
}
