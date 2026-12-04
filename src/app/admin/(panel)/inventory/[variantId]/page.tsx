import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { PageHeader, Panel, fmtDate } from "@/components/admin/ui";
import { adjustStockAction } from "../actions";
import { AdjustDialog } from "../adjust-dialog";

export const metadata: Metadata = { title: "Stock history" };

const REASON: Record<string, string> = {
  ORDER_RESERVE: "Reserved for order",
  ORDER_RELEASE: "Reservation released",
  ORDER_SHIP: "Shipped",
  RETURN_RESTOCK: "Return restocked",
  ADJUSTMENT: "Adjustment",
  RESTOCK: "Restock",
};

export default async function VariantHistory({ params }: PageProps<"/admin/inventory/[variantId]">) {
  await requireStaff();
  const id = Number((await params).variantId);
  if (!Number.isInteger(id)) notFound();
  const v = await db.variant.findUnique({
    where: { id },
    include: {
      product: { select: { id: true, name: true } },
      movements: { orderBy: { createdAt: "desc" }, take: 300, include: { order: { select: { number: true } }, staff: { select: { name: true } } } },
    },
  });
  if (!v) notFound();
  return (
    <>
      <PageHeader
        back={{ href: "/admin/inventory", label: "Inventory" }}
        title={`${v.product.name} · ${v.label}`}
        subtitle={
          <>
            <span className="font-mono">{v.sku}</span> · on hand {v.stockOnHand} · reserved {v.stockReserved} · available {v.stockOnHand - v.stockReserved}
          </>
        }
        actions={<AdjustDialog action={adjustStockAction.bind(null, v.id)} label={v.label} onHand={v.stockOnHand} reserved={v.stockReserved} />}
      />
      <Panel bodyClass="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-line text-xs text-muted">
            <tr>
              <th className="px-4 py-2 font-medium">When</th>
              <th className="px-3 py-2 font-medium">What</th>
              <th className="px-3 py-2 text-right font-medium">On hand</th>
              <th className="px-3 py-2 text-right font-medium">Reserved</th>
              <th className="px-3 py-2 font-medium">Order / note</th>
              <th className="px-3 py-2 font-medium">By</th>
            </tr>
          </thead>
          <tbody>
            {v.movements.map((m) => (
              <tr key={m.id} className="border-b border-line/70 last:border-0">
                <td className="px-4 py-2 whitespace-nowrap text-muted">{fmtDate(m.createdAt)}</td>
                <td className="px-3 py-2">{REASON[m.reason] ?? m.reason}</td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {m.onHandDelta ? <span className={m.onHandDelta > 0 ? "text-green" : "text-red-700"}>{m.onHandDelta > 0 ? `+${m.onHandDelta}` : m.onHandDelta}</span> : null} <span className="text-muted">→ {m.onHandAfter}</span>
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {m.reservedDelta ? (m.reservedDelta > 0 ? `+${m.reservedDelta}` : m.reservedDelta) : null} <span className="text-muted">→ {m.reservedAfter}</span>
                </td>
                <td className="px-3 py-2">
                  {m.order && (
                    <Link href={`/admin/orders/${m.order.number}`} className="font-mono text-xs text-green hover:underline">
                      {m.order.number}
                    </Link>
                  )}{" "}
                  <span className="text-muted">{m.note}</span>
                </td>
                <td className="px-3 py-2 text-muted">{m.staff?.name ?? (m.orderId ? "Order" : "—")}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!v.movements.length && <p className="p-4 text-sm text-muted">No stock changes recorded.</p>}
      </Panel>
    </>
  );
}
