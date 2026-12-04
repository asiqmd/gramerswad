import type { Metadata } from "next";
import Link from "next/link";
import { Phone, ShoppingCart, MessageCircle } from "lucide-react";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { takaEn } from "@/lib/money";
import { PageHeader, Pagination, SEARCH_PARAM, withParams, ago, Pill } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/forms";
import { abandonedStatusAction } from "../orders/actions";

export const metadata: Metadata = { title: "Abandoned carts" };

const TABS = [
  { key: "OPEN", label: "Not called" },
  { key: "CALLED", label: "Called" },
  { key: "CONVERTED", label: "Became orders" },
  { key: "DISMISSED", label: "Dismissed" },
];
const PER_PAGE = 40;

export default async function AbandonedPage({ searchParams }: PageProps<"/admin/abandoned">) {
  await requireStaff();
  const sp = await searchParams;
  const status = TABS.some((t) => t.key === SEARCH_PARAM(sp.status)) ? SEARCH_PARAM(sp.status) : "OPEN";
  const page = Math.max(1, Number(SEARCH_PARAM(sp.page)) || 1);
  // give shoppers 30 minutes to finish on their own before they show up here
  // eslint-disable-next-line react-hooks/purity -- server component, rendered per request
  const settled = new Date(Date.now() - 30 * 60 * 1000);
  const where = { status, ...(status === "OPEN" ? { updatedAt: { lt: settled } } : {}) };
  const [counts, total, rows] = await Promise.all([
    db.abandonedCheckout.groupBy({ by: ["status"], _count: true, where: { OR: [{ status: { not: "OPEN" } }, { updatedAt: { lt: settled } }] } }),
    db.abandonedCheckout.count({ where }),
    db.abandonedCheckout.findMany({ where, orderBy: { updatedAt: "desc" }, skip: (page - 1) * PER_PAGE, take: PER_PAGE }),
  ]);
  const districts = await db.district.findMany({ where: { id: { in: rows.map((r) => r.districtId).filter((x): x is number => !!x) } }, select: { id: true, name: true } });
  const orderNumbers = await db.order.findMany({ where: { id: { in: rows.map((r) => r.convertedOrderId).filter((x): x is number => !!x) } }, select: { id: true, number: true } });

  return (
    <>
      <PageHeader title="Abandoned carts" subtitle="People who filled in their phone at checkout but didn't place the order. A quick call often saves the sale." />
      <div className="mb-3 flex gap-1 overflow-x-auto" role="tablist">
        {TABS.map((t) => {
          const n = counts.find((c) => c.status === t.key)?._count ?? 0;
          const on = t.key === status;
          return (
            <Link key={t.key} role="tab" aria-selected={on} href={withParams("/admin/abandoned", {}, { status: t.key })} className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm ${on ? "bg-green text-white" : "hover:bg-black/5"}`}>
              {t.label}
              <span className={`rounded-full px-1.5 text-xs tabular-nums ${on ? "bg-white/20" : "bg-stone-200/70 text-muted"}`}>{n}</span>
            </Link>
          );
        })}
      </div>

      <div className="rounded-xl border border-line bg-white">
        {rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-16 text-center text-muted">
            <ShoppingCart className="size-10 text-kraft" aria-hidden />
            <p>Nothing here.</p>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((r) => {
              const items = (Array.isArray(r.items) ? r.items : []) as { variantId: number; quantity: number; name: string; label: string; price: number }[];
              const district = districts.find((d) => d.id === r.districtId)?.name;
              const orderNo = orderNumbers.find((o) => o.id === r.convertedOrderId)?.number;
              return (
                <li key={r.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-start">
                  <div className="min-w-0 md:w-64">
                    <p className="font-medium">{r.name || "No name given"}</p>
                    <a href={`tel:${r.phone}`} className="font-mono text-sm text-green hover:underline">
                      {r.phone}
                    </a>
                    <p className="text-xs text-muted">
                      {ago(r.updatedAt)}
                      {district ? ` · ${district}` : ""}
                    </p>
                    {r.addressLine && <p className="mt-1 truncate text-xs text-muted">{r.addressLine}</p>}
                  </div>
                  <div className="min-w-0 flex-1 text-sm">
                    <ul className="space-y-0.5">
                      {items.map((i) => (
                        <li key={i.variantId} className="flex justify-between gap-3">
                          <span className="truncate">
                            {i.quantity} × {i.name} <span className="text-muted">({i.label})</span>
                          </span>
                          <span className="shrink-0 tabular-nums">{takaEn(i.price * i.quantity)}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-1 text-right font-semibold tabular-nums">{takaEn(r.subtotal)}</p>
                    {r.notes && <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs whitespace-pre-line">{r.notes}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2 md:w-56 md:flex-col md:items-stretch">
                    {status === "CONVERTED" ? (
                      orderNo ? (
                        <Link href={`/admin/orders/${orderNo}`} className="btn-outline py-1.5 text-sm">
                          {orderNo}
                        </Link>
                      ) : (
                        <Pill tone="green">Converted</Pill>
                      )
                    ) : (
                      <>
                        <a href={`tel:${r.phone}`} className="btn-green py-1.5 text-sm">
                          <Phone className="size-4" /> Call
                        </a>
                        <a href={`https://wa.me/88${r.phone}`} target="_blank" rel="noreferrer" className="btn-ghost py-1.5 text-sm">
                          <MessageCircle className="size-4" /> WhatsApp
                        </a>
                        <Link href={`/admin/orders/new?abandoned=${r.id}`} className="btn-outline py-1.5 text-sm">
                          Create order
                        </Link>
                        {status !== "CALLED" && (
                          <ActionButton
                            className="btn-ghost py-1.5 text-sm"
                            action={abandonedStatusAction.bind(null, r.id, "CALLED")}
                            confirm={{ title: "Mark as called", fields: <input name="note" placeholder="What did they say? (optional)" className="field text-sm" />, confirmLabel: "Save" }}
                          >
                            Mark called
                          </ActionButton>
                        )}
                        {status !== "DISMISSED" ? (
                          <ActionButton className="btn-ghost py-1.5 text-sm text-muted" action={abandonedStatusAction.bind(null, r.id, "DISMISSED")}>
                            Dismiss
                          </ActionButton>
                        ) : (
                          <ActionButton className="btn-ghost py-1.5 text-sm" action={abandonedStatusAction.bind(null, r.id, "OPEN")}>
                            Reopen
                          </ActionButton>
                        )}
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <Pagination base="/admin/abandoned" params={{ status }} page={page} pages={Math.ceil(total / PER_PAGE)} total={total} />
      </div>
    </>
  );
}
