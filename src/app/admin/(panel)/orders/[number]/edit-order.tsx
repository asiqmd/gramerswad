"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { LoaderCircle, Pencil, RotateCcw } from "lucide-react";
import type { OrderStatus } from "@/generated/prisma/enums";
import { takaEn } from "@/lib/money";
import { toast } from "@/components/admin/toast";
import { LineEditor, PlaceFields, VariantPicker, type LineItem, type PlaceOpt } from "@/components/admin/order-inputs";
import { editOrderAction, quoteAdminOrderAction, type AdminQuote } from "../actions";

type Props = {
  order: {
    id: number;
    status: OrderStatus;
    customerName: string;
    customerPhone: string;
    districtId: number;
    thanaId: number | null;
    addressLine: string;
    note: string | null;
    subtotal: number;
    discount: number;
    deliveryFee: number;
    total: number;
    manualDiscount: number;
    feeOverride: number | null;
    couponCode: string | null;
    zoneName: string;
    items: LineItem[];
  };
  places: PlaceOpt[];
};

const toTaka = (p: number | null) => (p == null ? "" : String(p / 100));
const fromTaka = (s: string): number | null => {
  const t = s.replace(/,/g, "").trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN;
};

export function EditOrder({ order, places }: Props) {
  const initial = useMemo(
    () => ({
      items: order.items,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      districtId: order.districtId as number | null,
      thanaId: order.thanaId,
      addressLine: order.addressLine,
      note: order.note ?? "",
      fee: toTaka(order.feeOverride),
      extra: order.manualDiscount ? toTaka(order.manualDiscount) : "",
    }),
    [order],
  );
  const [f, setF] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [quote, setQuote] = useState<AdminQuote | null>(null);
  const [pending, start] = useTransition();

  // when the server sends a fresh order (after save), reset the form
  const [shownInitial, setShownInitial] = useState(initial);
  if (initial !== shownInitial) {
    setShownInitial(initial);
    setF(initial);
    setEditing(false);
  }

  const dirty = JSON.stringify(f) !== JSON.stringify(initial);
  const itemsKey = JSON.stringify(f.items.map((i) => [i.variantId, i.quantity]));

  useEffect(() => {
    if (!editing) return;
    const h = setTimeout(async () => {
      setQuote(
        await quoteAdminOrderAction({ items: f.items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })), districtId: f.districtId, thanaId: f.thanaId, couponCode: order.couponCode, phone: f.customerPhone, couponLocked: true }),
      );
    }, 250);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, itemsKey, f.districtId, f.thanaId]);

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));
  const subtotal = f.items.reduce((s, i) => s + i.price * i.quantity, 0);
  const feeOverride = fromTaka(f.fee);
  const extra = fromTaka(f.extra) ?? 0;
  const couponPart = quote ? quote.discount : Math.max(0, order.discount - order.manualDiscount);
  const fee = feeOverride != null && !Number.isNaN(feeOverride) ? feeOverride : (quote?.deliveryFee ?? order.deliveryFee);
  const discount = Math.min(subtotal, couponPart + (Number.isNaN(extra) ? 0 : extra));
  const total = subtotal - discount + fee;
  const availability = useMemo(() => {
    if (!quote) return undefined;
    // add back what this order already holds, so its own reservation doesn't count against it
    const held = new Map(order.items.map((i) => [i.variantId, i.quantity]));
    return new Map(quote.lines.map((l) => [l.variantId, l.available + (held.get(l.variantId) ?? 0)]));
  }, [quote, order.items]);

  const save = () => {
    if (feeOverride != null && Number.isNaN(feeOverride)) return setErrors({ deliveryFee: "Enter a number" });
    if (Number.isNaN(extra)) return setErrors({ extraDiscount: "Enter a number" });
    start(async () => {
      const r = await editOrderAction(order.id, {
        items: f.items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
        customerName: f.customerName,
        customerPhone: f.customerPhone,
        districtId: f.districtId ?? 0,
        thanaId: f.thanaId,
        addressLine: f.addressLine,
        note: f.note.trim() || null,
        deliveryFee: feeOverride,
        extraDiscount: extra || null,
      });
      setErrors(r.ok ? {} : (r as { fieldErrors?: Record<string, string> }).fieldErrors ?? {});
      toast(r.ok, r.message);
    });
  };

  const err = (k: string) => (errors[k] ? <span className="mt-1 block text-xs text-red-600">{errors[k]}</span> : null);

  return (
    <section className="rounded-xl border border-line bg-white" aria-label="Order details">
      <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <h2 className="text-sm font-semibold">Items & delivery</h2>
        {!editing ? (
          <button type="button" onClick={() => setEditing(true)} className="btn-ghost px-2 py-1 text-xs">
            <Pencil className="size-3.5" /> Edit
          </button>
        ) : (
          <span className="text-xs text-muted">Editing · prices already on the order are kept</span>
        )}
      </header>

      {editing && (
        <div className="border-b border-line p-3">
          <VariantPicker
            exclude={f.items.map((i) => i.variantId)}
            onPick={(v) =>
              set(
                "items",
                f.items.some((i) => i.variantId === v.variantId)
                  ? f.items.map((i) => (i.variantId === v.variantId ? { ...i, quantity: Math.min(50, i.quantity + 1) } : i))
                  : [...f.items, { variantId: v.variantId, productName: v.productName, label: v.label, sku: v.sku, price: v.price, quantity: 1, image: v.image }],
              )
            }
          />
          {err("items")}
        </div>
      )}

      {editing ? (
        <LineEditor items={f.items} onChange={(items) => set("items", items)} availability={availability} />
      ) : (
        <ul className="divide-y divide-line">
          {order.items.map((i) => (
            <li key={i.variantId} className="flex items-center gap-3 px-4 py-3 text-sm">
              <div className="size-11 shrink-0 overflow-hidden rounded-md bg-cream">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {i.image && <img src={i.image} alt="" className="size-full object-cover" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{i.productName}</p>
                <p className="text-xs text-muted">
                  {i.label} · <span className="font-mono">{i.sku}</span>
                </p>
              </div>
              <span className="text-muted tabular-nums">
                {i.quantity} × {takaEn(i.price)}
              </span>
              <span className="w-20 text-right font-medium tabular-nums">{takaEn(i.price * i.quantity)}</span>
            </li>
          ))}
        </ul>
      )}

      <dl className="space-y-1 border-t border-line px-4 py-3 text-sm">
        <div className="flex justify-between">
          <dt className="text-muted">Subtotal</dt>
          <dd className="tabular-nums">{takaEn(editing ? subtotal : order.subtotal)}</dd>
        </div>
        {(editing ? discount : order.discount) > 0 && (
          <div className="flex justify-between">
            <dt className="text-muted">Discount{order.couponCode ? ` (${order.couponCode}${order.manualDiscount || extra ? " + manual" : ""})` : ""}</dt>
            <dd className="tabular-nums">−{takaEn(editing ? discount : order.discount)}</dd>
          </div>
        )}
        <div className="flex justify-between">
          <dt className="text-muted">
            Delivery · {editing ? (quote?.zoneName ?? order.zoneName) : order.zoneName}
            {(editing ? feeOverride != null : order.feeOverride != null) && " (set by staff)"}
          </dt>
          <dd className="tabular-nums">{(editing ? fee : order.deliveryFee) ? takaEn(editing ? fee : order.deliveryFee) : "Free"}</dd>
        </div>
        <div className="flex justify-between border-t border-line pt-1.5 text-base font-semibold">
          <dt>Cash to collect</dt>
          <dd className="tabular-nums">{takaEn(editing ? total : order.total)}</dd>
        </div>
        {editing && dirty && <p className="text-right text-xs text-muted">Estimate. Final totals are worked out when you save.</p>}
      </dl>

      <div className="border-t border-line p-4">
        {!editing ? (
          <div className="text-sm">
            <p className="font-medium">{order.customerName}</p>
            <p className="font-mono">{order.customerPhone}</p>
            <p className="mt-1">{order.addressLine}</p>
            <p className="text-muted">
              {[places.find((p) => p.id === order.districtId)?.thanas.find((t) => t.id === order.thanaId)?.name, places.find((p) => p.id === order.districtId)?.name].filter(Boolean).join(", ")} · {order.zoneName}
            </p>
            {order.note && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2">Customer note: {order.note}</p>}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="label">Name</span>
                <input value={f.customerName} onChange={(e) => set("customerName", e.target.value)} className={`field text-sm ${errors.customerName ? "field-error" : ""}`} />
                {err("customerName")}
              </label>
              <label className="block">
                <span className="label">Phone</span>
                <input value={f.customerPhone} onChange={(e) => set("customerPhone", e.target.value)} inputMode="tel" className={`field font-mono text-sm ${errors.customerPhone ? "field-error" : ""}`} />
                {err("customerPhone")}
              </label>
            </div>
            <PlaceFields places={places} districtId={f.districtId} thanaId={f.thanaId} errors={errors} onChange={(d, t) => setF((s) => ({ ...s, districtId: d, thanaId: t }))} />
            <label className="block">
              <span className="label">Address</span>
              <textarea value={f.addressLine} onChange={(e) => set("addressLine", e.target.value)} rows={2} className={`field text-sm ${errors.addressLine ? "field-error" : ""}`} />
              {err("addressLine")}
            </label>
            <label className="block">
              <span className="label">Customer note</span>
              <input value={f.note} onChange={(e) => set("note", e.target.value)} maxLength={300} className="field text-sm" />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="label">Delivery fee (৳)</span>
                <input value={f.fee} onChange={(e) => set("fee", e.target.value)} inputMode="decimal" placeholder={`Auto: ${takaEn(quote?.deliveryFee ?? order.deliveryFee)}`} className={`field text-sm ${errors.deliveryFee ? "field-error" : ""}`} />
                <span className="mt-1 block text-xs text-muted">Leave empty to use the zone fee.</span>
                {err("deliveryFee")}
              </label>
              <label className="block">
                <span className="label">Extra discount (৳)</span>
                <input value={f.extra} onChange={(e) => set("extra", e.target.value)} inputMode="decimal" placeholder="0" className={`field text-sm ${errors.extraDiscount ? "field-error" : ""}`} />
                <span className="mt-1 block text-xs text-muted">On top of any coupon.</span>
                {err("extraDiscount")}
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                className="btn-ghost text-sm"
                disabled={pending}
                onClick={() => {
                  setF(initial);
                  setErrors({});
                  setEditing(false);
                }}
              >
                <RotateCcw className="size-4" /> Discard
              </button>
              <button type="button" className="btn-green text-sm" disabled={pending || !dirty || !f.items.length} onClick={save}>
                {pending && <LoaderCircle className="size-4 animate-spin" />} Save changes
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
