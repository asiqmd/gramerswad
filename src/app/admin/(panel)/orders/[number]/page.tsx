import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Ban, MessageCircle, Phone, Printer, RefreshCw, Truck, PackageCheck, ExternalLink, StickyNote, Undo2 } from "lucide-react";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { customerHistory } from "@/lib/order-service";
import { courier, COURIER_STATUS_LABEL } from "@/lib/courier";
import { PRE_SHIP, TRANSITIONS, STATUS_LABEL_EN } from "@/lib/order-status";
import type { OrderStatus } from "@/generated/prisma/enums";
import { takaEn } from "@/lib/money";
import { getPlaces } from "@/lib/catalog";
import { PageHeader, Panel, StatusPill, fmtDate, Pill } from "@/components/admin/ui";
import { ActionButton, ActionForm, Submit } from "@/components/admin/forms";
import { RISK_LABEL, SOURCE_LABEL, CANCEL_REASONS, handoverLeft } from "@/lib/admin/labels";
import {
  addNoteAction,
  blockPhoneAction,
  bookCourierAction,
  receiveReturnAction,
  syncCourierAction,
  transitionAction,
} from "../actions";
import { EditOrder } from "./edit-order";
import { FraudCheck } from "./fraud-check";

export async function generateMetadata({ params }: PageProps<"/admin/orders/[number]">): Promise<Metadata> {
  return { title: (await params).number };
}

const EVENT_DOT: Record<string, string> = {
  STATUS: "bg-green",
  NOTE: "bg-amber-500",
  EDIT: "bg-sky-500",
  COURIER: "bg-violet-500",
  SMS: "bg-stone-400",
  SYSTEM: "bg-stone-400",
};

export default async function OrderDetail({ params }: PageProps<"/admin/orders/[number]">) {
  const staff = await requireStaff();
  const { number } = await params;
  const order = await db.order.findUnique({
    where: { number: decodeURIComponent(number) },
    include: {
      items: { include: { variant: { select: { product: { select: { slug: true, images: { take: 1, orderBy: { sortOrder: "asc" } } } } } } }, orderBy: { id: "asc" } },
      events: { orderBy: { createdAt: "desc" }, include: { staff: { select: { name: true } } } },
      shipment: true,
      customer: { select: { id: true, isBlocked: true, blockReason: true, notes: true, createdAt: true } },
    },
  });
  if (!order) notFound();

  const [history, places, sms] = await Promise.all([
    customerHistory(order.customerPhone),
    PRE_SHIP.includes(order.status) ? getPlaces() : Promise.resolve([]),
    db.smsLog.findMany({ where: { phone: order.customerPhone, createdAt: { gte: order.createdAt } }, orderBy: { createdAt: "desc" }, take: 8 }),
  ]);
  const provider = courier();
  const next = TRANSITIONS[order.status];
  const preShip = PRE_SHIP.includes(order.status);
  const id = order.id;
  const t = (to: OrderStatus) => transitionAction.bind(null, id, to);
  const wa = `https://wa.me/88${order.customerPhone}`;
  const hoursLeft = preShip ? handoverLeft((order.confirmedAt ?? order.createdAt).toISOString()) : null;
  const canManage = staff.role !== "PACKER";

  // ── status buttons ──
  const buttons: React.ReactNode[] = [];
  if (next.includes("CONFIRMED"))
    buttons.push(
      <ActionButton key="confirm" className="btn-green text-sm" action={t("CONFIRMED")}>
        {order.status === "PENDING" ? "Confirm order" : "Back to confirmed"}
      </ActionButton>,
    );
  if (next.includes("PACKED"))
    buttons.push(
      <ActionButton key="pack" className="btn-outline text-sm" action={t("PACKED")}>
        <PackageCheck className="size-4" /> Mark packed
      </ActionButton>,
    );
  if (["CONFIRMED", "PACKED"].includes(order.status) && !order.shipment?.consignmentId) {
    buttons.push(
      <ActionButton
        key="book"
        className="btn-orange text-sm"
        action={bookCourierAction.bind(null, id)}
        confirm={{ title: `Book ${order.number} with ${provider.name === "mock" ? "the courier (test mode)" : "Steadfast"}?`, body: `COD ${takaEn(order.codAmount)} to ${order.customerName}, ${order.districtName}. Stock leaves the shelf and the customer gets the tracking SMS.`, confirmLabel: "Book courier" }}
      >
        <Truck className="size-4" /> Book courier
      </ActionButton>,
      <ActionButton
        key="ship"
        className="btn-ghost text-sm"
        action={t("SHIPPED")}
        confirm={{
          title: "Mark as shipped without booking?",
          body: "Use this for parcels sent with another courier or delivered by hand. Stock leaves the shelf.",
          confirmLabel: "Mark shipped",
          fields: <input name="note" placeholder="Courier name / tracking (optional)" className="field text-sm" />,
        }}
      >
        Shipped another way
      </ActionButton>,
    );
  }
  if (next.includes("DELIVERED"))
    buttons.push(
      <ActionButton key="deliv" className="btn-green text-sm" action={t("DELIVERED")} confirm={{ title: "Mark as delivered?", body: `The customer paid ${takaEn(order.codAmount)} cash and kept everything.`, confirmLabel: "Delivered" }}>
        Delivered
      </ActionButton>,
    );
  if (next.includes("PARTIAL_DELIVERED"))
    buttons.push(
      <ActionButton
        key="partial"
        className="btn-outline text-sm"
        action={t("PARTIAL_DELIVERED")}
        confirm={{
          title: "Partial delivery",
          body: "How many of each item did the customer keep? The rest comes back with the courier; receive it from this page when it arrives.",
          confirmLabel: "Save partial delivery",
          fields: (
            <div className="space-y-2">
              {order.items.map((i) => (
                <label key={i.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 flex-1 truncate">
                    {i.productName} <span className="text-muted">({i.variantLabel})</span>
                  </span>
                  <span className="flex items-center gap-1 text-xs text-muted">
                    kept
                    <input type="number" name={`kept_${i.id}`} min={0} max={i.quantity} defaultValue={i.quantity} className="field w-16 py-1 text-sm" /> / {i.quantity}
                  </span>
                </label>
              ))}
            </div>
          ),
        }}
      >
        Partly delivered
      </ActionButton>,
    );
  if (next.includes("RETURNING"))
    buttons.push(
      <ActionButton key="returning" className="btn-ghost text-sm" action={t("RETURNING")} confirm={{ title: "Mark as returning?", body: "The parcel is on its way back to you.", fields: <input name="note" placeholder="Why? (optional)" className="field text-sm" />, confirmLabel: "Returning" }}>
        <Undo2 className="size-4" /> Returning
      </ActionButton>,
    );
  if (next.includes("RETURNED"))
    buttons.push(
      <ActionButton
        key="returned"
        className="btn-outline text-sm"
        action={t("RETURNED")}
        confirm={{
          title: "Return received?",
          body: "Confirm the parcel is back with you.",
          confirmLabel: "Return received",
          fields: (
            <>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="restock" defaultChecked className="size-4 accent-green" /> Put the items back in stock
              </label>
              <p className="text-xs text-muted">Untick if anything is damaged or opened (e.g. leaked oil or honey). You can adjust stock later in Inventory.</p>
              <input name="note" placeholder="Condition / note (optional)" className="field text-sm" />
            </>
          ),
        }}
      >
        Return received
      </ActionButton>,
    );
  if (next.includes("ON_HOLD"))
    buttons.push(
      <ActionButton key="hold" className="btn-ghost text-sm" action={t("ON_HOLD")} confirm={{ title: "Put on hold?", body: "For example: customer asked to deliver later or didn't answer.", fields: <input name="note" required placeholder="Reason" className="field text-sm" />, confirmLabel: "Put on hold" }}>
        Hold
      </ActionButton>,
    );
  if (next.includes("CANCELLED"))
    buttons.push(
      <ActionButton
        key="cancel"
        className="btn-ghost text-sm text-red-700 hover:bg-red-50"
        action={t("CANCELLED")}
        confirm={{
          title: `Cancel ${order.number}?`,
          body: "Reserved stock goes back on sale and the coupon use is released. This can't be undone.",
          danger: true,
          confirmLabel: "Cancel order",
          fields: (
            <>
              <select name="reason" className="field text-sm" defaultValue={CANCEL_REASONS[0]} aria-label="Reason">
                {CANCEL_REASONS.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
              <input name="note" placeholder="Details (optional)" className="field text-sm" />
            </>
          ),
        }}
      >
        Cancel
      </ActionButton>,
    );
  if (order.status === "PARTIAL_DELIVERED" && !order.returnedAt)
    buttons.push(
      <ActionButton key="recv" className="btn-outline text-sm" action={receiveReturnAction.bind(null, id)} confirm={{ title: "Receive returned items?", body: "Puts the items the customer didn't keep back in stock.", confirmLabel: "Receive & restock" }}>
        Receive returned items
      </ActionButton>,
    );

  const editable = preShip;

  return (
    <>
      <PageHeader
        back={{ href: "/admin/orders", label: "Orders" }}
        title={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono">{order.number}</span>
            <StatusPill status={order.status} className="text-sm" />
          </span>
        }
        subtitle={
          <>
            {fmtDate(order.createdAt)} · {SOURCE_LABEL[order.source] ?? order.source}
            {order.cancelReason && <> · Cancelled: {order.cancelReason}</>}
          </>
        }
        actions={
          <>
            <a href={`/admin/print?type=invoice&ids=${id}`} target="_blank" rel="noreferrer" className="btn-ghost text-sm">
              <Printer className="size-4" /> Invoice
            </a>
            <a href={`/admin/print?type=label&ids=${id}`} target="_blank" rel="noreferrer" className="btn-ghost text-sm">
              <Printer className="size-4" /> Label
            </a>
          </>
        }
      />

      {buttons.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white p-3">
          <span className="mr-1 text-xs font-medium text-muted uppercase">Next step</span>
          {buttons}
          {hoursLeft != null && (
            <span className={`ml-auto text-xs ${hoursLeft < 0 ? "font-semibold text-red-700" : hoursLeft < 12 ? "font-medium text-orange-dark" : "text-muted"}`}>
              {hoursLeft < 0 ? `Courier handover is ${-hoursLeft}h late (48h rule)` : `${hoursLeft}h left to hand to courier`}
            </span>
          )}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          {editable ? (
            <EditOrder
              order={{
                id,
                status: order.status,
                customerName: order.customerName,
                customerPhone: order.customerPhone,
                districtId: order.districtId,
                thanaId: order.thanaId,
                addressLine: order.addressLine,
                note: order.note,
                subtotal: order.subtotal,
                discount: order.discount,
                deliveryFee: order.deliveryFee,
                total: order.total,
                manualDiscount: order.manualDiscount,
                feeOverride: order.feeOverride,
                couponCode: order.couponCode,
                zoneName: order.zoneName,
                items: order.items.map((i) => ({
                  variantId: i.variantId,
                  productName: i.productName,
                  label: i.variantLabel,
                  sku: i.sku,
                  price: i.unitPrice,
                  quantity: i.quantity,
                  image: i.variant.product.images[0]?.url ?? null,
                })),
              }}
              places={places.map((p) => ({ id: p.id, name: p.name, bnName: p.bnName, thanas: p.thanas.map((t) => ({ id: t.id, name: t.name, bnName: t.bnName })) }))}
            />
          ) : (
            <>
              <Panel title={`Items (${order.items.length})`} bodyClass="">
                <ul className="divide-y divide-line">
                  {order.items.map((i) => (
                    <li key={i.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                      <div className="size-11 shrink-0 overflow-hidden rounded-md bg-cream">
                        {i.variant.product.images[0] && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={i.variant.product.images[0].url} alt="" className="size-full object-cover" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{i.productName}</p>
                        <p className="text-xs text-muted">
                          {i.variantLabel} · <span className="font-mono">{i.sku}</span>
                          {i.deliveredQty != null && <> · kept {i.deliveredQty}/{i.quantity}</>}
                        </p>
                      </div>
                      <span className="text-muted tabular-nums">
                        {i.quantity} × {takaEn(i.unitPrice)}
                      </span>
                      <span className="w-20 text-right font-medium tabular-nums">{takaEn(i.lineTotal)}</span>
                    </li>
                  ))}
                </ul>
                <Totals order={order} />
              </Panel>
              <Panel title="Delivery">
                <p className="font-medium">{order.customerName}</p>
                <p className="font-mono text-sm">{order.customerPhone}</p>
                <p className="mt-1 text-sm">{order.addressLine}</p>
                <p className="text-sm text-muted">
                  {[order.thanaName, order.districtName].filter(Boolean).join(", ")} · {order.zoneName}
                </p>
                {order.note && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm">Customer note: {order.note}</p>}
              </Panel>
            </>
          )}

          <Panel title="Timeline" bodyClass="p-4">
            <ActionForm action={addNoteAction.bind(null, id)} resetOnSuccess className="mb-4 flex gap-2">
              <label className="flex-1">
                <span className="sr-only">Add a note</span>
                <input name="message" maxLength={1000} placeholder="Add a note (call result, customer request…)" className="field py-2 text-sm" />
              </label>
              <Submit className="btn-outline py-2 text-sm">
                <StickyNote className="size-4" /> Add
              </Submit>
            </ActionForm>
            <ol className="relative space-y-3 border-l border-line pl-4">
              {order.events.map((e) => (
                <li key={e.id} className="relative text-sm">
                  <span className={`absolute top-1.5 -left-[21px] size-2.5 rounded-full ring-4 ring-white ${EVENT_DOT[e.type] ?? "bg-stone-400"}`} aria-hidden />
                  <p className={e.type === "NOTE" ? "rounded-lg bg-amber-50 px-2.5 py-1.5" : ""}>
                    {e.toStatus && e.type === "STATUS" && <StatusPill status={e.toStatus} className="mr-1.5" />}
                    {e.message}
                  </p>
                  <p className="text-xs text-muted">
                    {fmtDate(e.createdAt)}
                    {e.staff ? ` · ${e.staff.name}` : e.type === "COURIER" ? " · courier" : e.type === "STATUS" && !e.staffId && e.toStatus !== "PENDING" ? " · system" : ""}
                  </p>
                </li>
              ))}
            </ol>
          </Panel>
        </div>

        <aside className="space-y-4">
          <Panel
            title="Customer"
            actions={
              order.customer.id && (
                <Link href={`/admin/customers/${order.customer.id}`} className="text-xs text-green hover:underline">
                  Profile
                </Link>
              )
            }
          >
            <p className="font-medium">{order.customerName}</p>
            <p className="font-mono text-sm">{order.customerPhone}</p>
            {order.customerEmail && <p className="text-sm text-muted">{order.customerEmail}</p>}
            <div className="mt-3 flex gap-2">
              <a href={`tel:${order.customerPhone}`} className="btn-green flex-1 py-2 text-sm">
                <Phone className="size-4" /> Call
              </a>
              <a href={wa} target="_blank" rel="noreferrer" className="btn-outline flex-1 py-2 text-sm">
                <MessageCircle className="size-4" /> WhatsApp
              </a>
            </div>
            {order.customer.isBlocked && (
              <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
                <Ban className="mr-1 inline size-4" /> Blocked{order.customer.blockReason ? `: ${order.customer.blockReason}` : ""}
              </p>
            )}
            <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-stone-50 py-2">
                <dt className="text-[11px] text-muted">Orders</dt>
                <dd className="font-semibold tabular-nums">{history.total}</dd>
              </div>
              <div className="rounded-lg bg-stone-50 py-2">
                <dt className="text-[11px] text-muted">Delivered</dt>
                <dd className="font-semibold text-green tabular-nums">{history.delivered}</dd>
              </div>
              <div className="rounded-lg bg-stone-50 py-2">
                <dt className="text-[11px] text-muted">Failed</dt>
                <dd className={`font-semibold tabular-nums ${history.failed ? "text-red-700" : ""}`}>{history.failed}</dd>
              </div>
            </dl>
            {history.successRate != null && <p className="mt-2 text-xs text-muted">Success rate with us: {history.successRate}%</p>}
            {provider.fraudCheck && <FraudCheck phone={order.customerPhone} />}
            {canManage && !order.customer.isBlocked && (
              <div className="mt-3 border-t border-line pt-3">
                <ActionButton
                  className="text-xs text-red-700 hover:underline"
                  action={blockPhoneAction.bind(null, order.customerPhone)}
                  confirm={{
                    title: `Block ${order.customerPhone}?`,
                    body: "They won't be able to place COD orders on the website. Staff can still create orders for them. You can unblock from the customer profile.",
                    danger: true,
                    confirmLabel: "Block",
                    fields: <input name="reason" required placeholder="Reason (e.g. refused 3 parcels)" className="field text-sm" />,
                  }}
                >
                  Block this phone…
                </ActionButton>
              </div>
            )}
          </Panel>

          {preShip && order.riskFlags.length > 0 && (
            <Panel title="Check before confirming">
              <ul className="space-y-2 text-sm">
                {order.riskFlags.map((f) => (
                  <li key={f}>
                    <Pill tone={RISK_LABEL[f]?.tone === "red" ? "red" : RISK_LABEL[f]?.tone === "amber" ? "amber" : "stone"}>{RISK_LABEL[f]?.label ?? f}</Pill>
                    <p className="mt-0.5 text-xs text-muted">{RISK_LABEL[f]?.hint}</p>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          <Panel
            title="Courier"
            actions={
              order.shipment?.consignmentId &&
              ["SHIPPED", "RETURNING"].includes(order.status) && (
                <ActionButton className="btn-ghost px-2 py-1 text-xs" action={syncCourierAction.bind(null, id)} title="Ask the courier for the latest status">
                  <RefreshCw className="size-3.5" /> Sync
                </ActionButton>
              )
            }
          >
            {order.shipment ? (
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
                <dt className="text-muted">Courier</dt>
                <dd className="capitalize">{order.shipment.provider}</dd>
                {order.shipment.consignmentId && (
                  <>
                    <dt className="text-muted">Consignment</dt>
                    <dd className="font-mono">{order.shipment.consignmentId}</dd>
                  </>
                )}
                {order.shipment.trackingCode && (
                  <>
                    <dt className="text-muted">Tracking</dt>
                    <dd>
                      <a href={provider.trackingUrl(order.shipment.trackingCode)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono text-green hover:underline">
                        {order.shipment.trackingCode} <ExternalLink className="size-3" />
                      </a>
                    </dd>
                  </>
                )}
                <dt className="text-muted">Status</dt>
                <dd>{order.shipment.rawStatus ? COURIER_STATUS_LABEL[order.shipment.rawStatus] ?? order.shipment.rawStatus : "—"}</dd>
                <dt className="text-muted">COD</dt>
                <dd className="tabular-nums">
                  {takaEn(order.shipment.codAmount)}
                  {order.shipment.codCollected != null && <span className="text-muted"> · collected {takaEn(order.shipment.codCollected)}</span>}
                </dd>
                {order.shipment.courierFee != null && (
                  <>
                    <dt className="text-muted">Fee</dt>
                    <dd className="tabular-nums">{takaEn(order.shipment.courierFee)}</dd>
                  </>
                )}
                <dt className="text-muted">Last sync</dt>
                <dd>{fmtDate(order.shipment.lastSyncedAt)}</dd>
              </dl>
            ) : (
              <p className="text-sm text-muted">{preShip ? "Not booked yet. Confirm the order, then book the courier." : "Shipped without a courier booking."}</p>
            )}
          </Panel>

          <Panel title="Messages sent">
            {sms.length ? (
              <ul className="space-y-2 text-xs">
                {sms.map((m) => (
                  <li key={m.id}>
                    <p className="text-ink">{m.message}</p>
                    <p className="text-muted">
                      {fmtDate(m.createdAt)} · {m.status.toLowerCase()}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">No SMS sent for this order.</p>
            )}
          </Panel>

          <p className="px-1 text-xs text-muted">
            Status: {STATUS_LABEL_EN[order.status]}. Orders are never deleted; cancelled orders stay for the 6-year record rule.
          </p>
        </aside>
      </div>
    </>
  );
}

function Totals({ order }: { order: { subtotal: number; discount: number; deliveryFee: number; total: number; couponCode: string | null } }) {
  return (
    <dl className="space-y-1 border-t border-line px-4 py-3 text-sm">
      <div className="flex justify-between">
        <dt className="text-muted">Subtotal</dt>
        <dd className="tabular-nums">{takaEn(order.subtotal)}</dd>
      </div>
      {order.discount > 0 && (
        <div className="flex justify-between">
          <dt className="text-muted">Discount{order.couponCode ? ` (${order.couponCode})` : ""}</dt>
          <dd className="tabular-nums">−{takaEn(order.discount)}</dd>
        </div>
      )}
      <div className="flex justify-between">
        <dt className="text-muted">Delivery</dt>
        <dd className="tabular-nums">{order.deliveryFee ? takaEn(order.deliveryFee) : "Free"}</dd>
      </div>
      <div className="flex justify-between border-t border-line pt-1.5 text-base font-semibold">
        <dt>Cash to collect</dt>
        <dd className="tabular-nums">{takaEn(order.total)}</dd>
      </div>
    </dl>
  );
}
