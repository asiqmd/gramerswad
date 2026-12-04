"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Ban, History } from "lucide-react";
import { takaEn } from "@/lib/money";
import { toast } from "@/components/admin/toast";
import { LineEditor, PlaceFields, VariantPicker, newKey, type LineItem, type PlaceOpt } from "@/components/admin/order-inputs";
import { createOrderAction, lookupCustomerAction, quoteAdminOrderAction, type AdminQuote } from "../actions";

type Lookup = Awaited<ReturnType<typeof lookupCustomerAction>>;
type Initial = { phone: string; name: string; addressLine: string; districtId: number | null; items: LineItem[]; abandonedToken: string | null; converted: boolean } | null;

export function NewOrderForm({ places, initial }: { places: PlaceOpt[]; initial: Initial }) {
  const router = useRouter();
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [name, setName] = useState(initial?.name ?? "");
  const [districtId, setDistrictId] = useState<number | null>(initial?.districtId ?? null);
  const [thanaId, setThanaId] = useState<number | null>(null);
  const [addressLine, setAddressLine] = useState(initial?.addressLine ?? "");
  const [note, setNote] = useState("");
  const [coupon, setCoupon] = useState("");
  const [items, setItems] = useState<LineItem[]>(initial?.items ?? []);
  const [confirmNow, setConfirmNow] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [found, setLookup] = useState<{ phone: string; r: Lookup } | null>(null);
  const lookup = found?.phone === phone ? found.r : null;
  const [quote, setQuote] = useState<AdminQuote | null>(null);
  const [pending, start] = useTransition();
  const key = useRef(newKey());
  const filledFrom = useRef<string | null>(null);

  // look the phone up once it's a full number; fill empty fields from the last order
  useEffect(() => {
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 11) return;
    const h = setTimeout(async () => {
      const r = await lookupCustomerAction(phone);
      setLookup({ phone, r });
      if (r && filledFrom.current !== r.phone) {
        filledFrom.current = r.phone;
        if (!name && r.name) setName(r.name);
        if (r.last && !addressLine) {
          setAddressLine(r.last.addressLine);
          setDistrictId(r.last.districtId);
          setThanaId(r.last.thanaId);
        }
      }
    }, 300);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phone]);

  const itemsKey = JSON.stringify(items.map((i) => [i.variantId, i.quantity]));
  useEffect(() => {
    const h = setTimeout(async () => {
      setQuote(await quoteAdminOrderAction({ items: items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })), districtId, thanaId, couponCode: coupon.trim() || null, phone }));
    }, 300);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsKey, districtId, thanaId, coupon]);

  const availability = useMemo(() => (quote ? new Map(quote.lines.map((l) => [l.variantId, l.available])) : undefined), [quote]);
  const short = items.some((i) => availability && (availability.get(i.variantId) ?? 0) < i.quantity);
  const district = places.find((p) => p.id === districtId);
  const thanaMissing = !!district?.thanas.length && !thanaId;

  const submit = () => {
    const fe: Record<string, string> = {};
    if (phone.replace(/\D/g, "").length < 11) fe.phone = "Enter an 11-digit mobile number";
    if (name.trim().length < 2) fe.name = "Enter the name";
    if (!districtId) fe.districtId = "Pick a district";
    if (addressLine.trim().length < 6) fe.addressLine = "Enter the full address";
    if (!items.length) fe.items = "Add at least one product";
    setErrors(fe);
    if (Object.keys(fe).length) return toast(false, "Fill in the highlighted fields.");
    start(async () => {
      const r = await createOrderAction({
        idempotencyKey: key.current,
        name,
        phone,
        districtId: districtId!,
        thanaId,
        addressLine,
        note: note.trim() || null,
        couponCode: coupon.trim() || null,
        items: items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
        abandonedToken: initial?.abandonedToken ?? null,
        confirmNow,
      });
      toast(r.ok, r.message);
      if (r.ok && r.data) router.push(`/admin/orders/${r.data.number}`);
      else if (!r.ok) {
        setErrors(r.fieldErrors ?? {});
        // a failed attempt may be retried with changes: use a fresh key
        key.current = newKey();
      }
    });
  };

  const err = (k: string) => (errors[k] ? <span className="mt-1 block text-xs text-red-600">{errors[k]}</span> : null);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-4">
        {initial?.converted && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">This cart already became an order. Creating another will make a second order.</p>}
        <section className="rounded-xl border border-line bg-white">
          <header className="border-b border-line px-4 py-2.5">
            <h2 className="text-sm font-semibold">Products</h2>
          </header>
          <div className="border-b border-line p-3">
            <VariantPicker
              exclude={items.map((i) => i.variantId)}
              onPick={(v) =>
                setItems((list) =>
                  list.some((i) => i.variantId === v.variantId)
                    ? list.map((i) => (i.variantId === v.variantId ? { ...i, quantity: Math.min(50, i.quantity + 1) } : i))
                    : [...list, { variantId: v.variantId, productName: v.productName, label: v.label, sku: v.sku, price: v.price, quantity: 1, image: v.image }],
                )
              }
            />
            {err("items")}
          </div>
          <LineEditor items={items} onChange={setItems} availability={availability} />
        </section>

        <section className="space-y-3 rounded-xl border border-line bg-white p-4">
          <h2 className="text-sm font-semibold">Customer & delivery</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="label">Mobile number</span>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoFocus placeholder="01XXXXXXXXX" className={`field font-mono text-sm ${errors.phone ? "field-error" : ""}`} />
              {err("phone")}
            </label>
            <label className="block">
              <span className="label">Name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} className={`field text-sm ${errors.name ? "field-error" : ""}`} />
              {err("name")}
            </label>
          </div>
          {lookup && (
            <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-3 py-2 text-sm ${lookup.isBlocked ? "bg-red-50 text-red-900" : "bg-stone-50"}`}>
              {lookup.isBlocked ? <Ban className="size-4" /> : <History className="size-4 text-muted" />}
              {lookup.orders ? (
                <span>
                  {lookup.orders} earlier order{lookup.orders === 1 ? "" : "s"} · {lookup.delivered} delivered · {lookup.failed} cancelled/returned
                </span>
              ) : (
                <span>New customer</span>
              )}
              {lookup.isBlocked && <span className="font-medium">Blocked{lookup.blockReason ? `: ${lookup.blockReason}` : ""}</span>}
            </div>
          )}
          <PlaceFields
            places={places}
            districtId={districtId}
            thanaId={thanaId}
            errors={errors}
            onChange={(d, t) => {
              setDistrictId(d);
              setThanaId(t);
            }}
          />
          <label className="block">
            <span className="label">Full address</span>
            <textarea value={addressLine} onChange={(e) => setAddressLine(e.target.value)} rows={2} placeholder="House, road, area, landmark" className={`field text-sm ${errors.addressLine ? "field-error" : ""}`} />
            {err("addressLine")}
          </label>
          <label className="block">
            <span className="label">
              Note for the courier <span className="font-normal text-muted">(optional)</span>
            </span>
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className="field text-sm" />
          </label>
        </section>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <section className="rounded-xl border border-line bg-white p-4">
          <h2 className="mb-3 text-sm font-semibold">Summary</h2>
          <label className="mb-3 block">
            <span className="label">Coupon</span>
            <input value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} placeholder="Optional" className="field font-mono text-sm uppercase" />
            {quote?.couponError && <span className="mt-1 block text-xs text-red-600">{quote.couponError}</span>}
          </label>
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted">Subtotal</dt>
              <dd className="tabular-nums">{takaEn(quote?.subtotal ?? items.reduce((s, i) => s + i.price * i.quantity, 0))}</dd>
            </div>
            {!!quote?.discount && (
              <div className="flex justify-between">
                <dt className="text-muted">Discount</dt>
                <dd className="tabular-nums">−{takaEn(quote.discount)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-muted">Delivery{quote?.zoneName ? ` · ${quote.zoneName}` : ""}</dt>
              <dd className="tabular-nums">{districtId ? (quote ? (quote.deliveryFee ? takaEn(quote.deliveryFee) : "Free") : "…") : "Pick district"}</dd>
            </div>
            <div className="flex justify-between border-t border-line pt-1.5 text-base font-semibold">
              <dt>Cash to collect</dt>
              <dd className="tabular-nums">{quote ? takaEn(quote.total) : "—"}</dd>
            </div>
          </dl>
          <label className="mt-4 flex items-start gap-2 text-sm">
            <input type="checkbox" checked={confirmNow} onChange={(e) => setConfirmNow(e.target.checked)} className="mt-0.5 size-4 accent-green" />
            <span>
              Mark as confirmed
              <span className="block text-xs text-muted">The customer already agreed on the phone.</span>
            </span>
          </label>
          {short && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">Some items don&apos;t have enough stock. Lower the quantity or restock first.</p>}
          {thanaMissing && <p className="mt-3 text-xs text-muted">Tip: pick the thana for the right delivery fee.</p>}
          <button type="button" disabled={pending || short} onClick={submit} className="btn-green mt-4 w-full">
            {pending && <LoaderCircle className="size-4 animate-spin" />} Create order
          </button>
          <p className="mt-2 text-center text-xs text-muted">The customer gets the order SMS if it&apos;s turned on.</p>
        </section>
      </aside>
    </div>
  );
}
