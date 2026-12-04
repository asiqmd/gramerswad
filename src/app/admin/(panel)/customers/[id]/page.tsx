import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Ban, MessageCircle, Phone, Plus } from "lucide-react";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { takaEn } from "@/lib/money";
import { customerHistory } from "@/lib/order-service";
import { PageHeader, Panel, StatusPill, fmtDate, Pill } from "@/components/admin/ui";
import { ActionButton, ActionForm, Field, Submit } from "@/components/admin/forms";
import { saveCustomerNotesAction, setBlockedAction } from "../actions";

export const metadata: Metadata = { title: "Customer" };

export default async function CustomerPage({ params }: PageProps<"/admin/customers/[id]">) {
  const staff = await requireStaff();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const c = await db.customer.findUnique({
    where: { id },
    include: {
      orders: { orderBy: { createdAt: "desc" }, take: 100, select: { id: true, number: true, status: true, total: true, createdAt: true, districtName: true, thanaName: true, addressLine: true, cancelReason: true } },
      reviews: { orderBy: { createdAt: "desc" }, take: 10, include: { product: { select: { name: true } } } },
    },
  });
  if (!c) notFound();
  const h = await customerHistory(c.phone);
  const spent = c.orders.filter((o) => o.status === "DELIVERED" || o.status === "PARTIAL_DELIVERED").reduce((s, o) => s + o.total, 0);
  const addresses = [...new Map(c.orders.map((o) => [`${o.addressLine}|${o.districtName}`, o])).values()].slice(0, 5);
  const canBlock = staff.role !== "PACKER";

  return (
    <>
      <PageHeader
        back={{ href: "/admin/customers", label: "Customers" }}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {c.name} {c.isBlocked && <Pill tone="red">Blocked</Pill>}
          </span>
        }
        subtitle={
          <>
            <span className="font-mono">{c.phone}</span> · customer since {fmtDate(c.createdAt, false)}
            {c.phoneVerifiedAt && " · phone verified"}
            {c.marketingOptIn && " · agreed to offers"}
          </>
        }
        actions={
          <>
            <a href={`tel:${c.phone}`} className="btn-green text-sm">
              <Phone className="size-4" /> Call
            </a>
            <a href={`https://wa.me/88${c.phone}`} target="_blank" rel="noreferrer" className="btn-outline text-sm">
              <MessageCircle className="size-4" /> WhatsApp
            </a>
            <Link href={`/admin/orders/new`} className="btn-ghost text-sm">
              <Plus className="size-4" /> New order
            </Link>
          </>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Orders", h.total],
          ["Delivered", h.delivered],
          ["Cancelled / returned", h.failed],
          ["Spent (delivered)", takaEn(spent)],
        ].map(([l, v]) => (
          <div key={String(l)} className="rounded-xl border border-line bg-white p-4">
            <p className="text-xs font-medium text-muted uppercase">{l}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{v}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Panel title="Orders" bodyClass="">
          <ul className="divide-y divide-line text-sm">
            {c.orders.map((o) => (
              <li key={o.id}>
                <Link href={`/admin/orders/${o.number}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-stone-50">
                  <span className="min-w-0 flex-1">
                    <span className="block font-mono text-[13px] font-semibold text-green">{o.number}</span>
                    <span className="block truncate text-xs text-muted">
                      {fmtDate(o.createdAt)} · {[o.thanaName, o.districtName].filter(Boolean).join(", ")}
                      {o.cancelReason ? ` · ${o.cancelReason}` : ""}
                    </span>
                  </span>
                  <StatusPill status={o.status} />
                  <span className="w-20 text-right tabular-nums">{takaEn(o.total)}</span>
                </Link>
              </li>
            ))}
            {!c.orders.length && <li className="p-4 text-muted">No orders.</li>}
          </ul>
        </Panel>
        <aside className="space-y-4">
          <Panel title="Details">
            <ActionForm action={saveCustomerNotesAction.bind(null, c.id)} className="space-y-3">
              <Field label="Name" name="name" defaultValue={c.name} required />
              <Field label="Email" name="email" type="email" defaultValue={c.email ?? ""} />
              <label className="block">
                <span className="label">Staff notes</span>
                <textarea name="notes" defaultValue={c.notes ?? ""} rows={3} placeholder="e.g. prefers evening delivery" className="field text-sm" />
              </label>
              <Submit className="btn-outline w-full text-sm">Save</Submit>
            </ActionForm>
          </Panel>
          <Panel title="Addresses used">
            <ul className="space-y-2 text-sm">
              {addresses.map((a) => (
                <li key={a.id}>
                  {a.addressLine}
                  <span className="block text-xs text-muted">{[a.thanaName, a.districtName].filter(Boolean).join(", ")}</span>
                </li>
              ))}
              {!addresses.length && <li className="text-muted">None yet.</li>}
            </ul>
          </Panel>
          {c.reviews.length > 0 && (
            <Panel title="Reviews">
              <ul className="space-y-2 text-sm">
                {c.reviews.map((r) => (
                  <li key={r.id}>
                    <span className="text-amber-600">{"★".repeat(r.rating)}</span> {r.product.name}
                    <span className="block text-xs text-muted">{r.comment}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          {canBlock && (
            <Panel title="Online ordering">
              {c.isBlocked ? (
                <>
                  <p className="mb-3 text-sm">
                    <Ban className="mr-1 inline size-4 text-red-700" /> Blocked{c.blockReason ? `: ${c.blockReason}` : ""}
                  </p>
                  <ActionButton className="btn-outline w-full text-sm" action={setBlockedAction.bind(null, c.id, false)} confirm={{ title: `Unblock ${c.phone}?`, body: "They can place cash-on-delivery orders on the website again.", confirmLabel: "Unblock" }}>
                    Unblock
                  </ActionButton>
                </>
              ) : (
                <>
                  <p className="mb-3 text-sm text-muted">Block numbers that keep refusing parcels. Staff can still create orders for them.</p>
                  <ActionButton
                    className="btn-ghost w-full text-sm text-red-700 hover:bg-red-50"
                    action={setBlockedAction.bind(null, c.id, true)}
                    confirm={{ title: `Block ${c.phone}?`, danger: true, confirmLabel: "Block", fields: <input name="reason" required placeholder="Reason" className="field text-sm" /> }}
                  >
                    <Ban className="size-4" /> Block from online orders
                  </ActionButton>
                </>
              )}
            </Panel>
          )}
        </aside>
      </div>
    </>
  );
}
