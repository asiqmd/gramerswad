"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Banknote, BadgePercent, Info, LoaderCircle, LockKeyhole, ShoppingBag, Trash, Truck, X } from "lucide-react";
import { useCart, useHydrated } from "@/components/shop/cart-store";
import { Qty } from "@/components/shop/qty";
import { normalizePhone } from "@/lib/phone";
import { taka } from "@/lib/money";
import { bnDigits } from "@/lib/bn";
import { trackEvent } from "@/lib/analytics-client";
import type { Place } from "@/lib/catalog";
import { placeOrderAction, quoteCheckout, requestCheckoutOtp, saveCheckoutDraft, type Quote } from "./actions";

type Saved = { name: string; phone: string; districtId: number; thanaId: number | null; addressLine: string; email: string } | null;
type Errors = Partial<Record<"name" | "phone" | "districtId" | "thanaId" | "addressLine" | "email" | "couponCode", string>>;

const DRAFT_KEY = "gs-checkout-token";
const uuid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`);

export function CheckoutForm({ places, saved, hotline }: { places: Place[]; saved: Saved; hotline: string }) {
  const hydrated = useHydrated();
  const lines = useCart((s) => s.lines);
  const setQty = useCart((s) => s.setQty);
  const remove = useCart((s) => s.remove);
  const clear = useCart((s) => s.clear);
  const router = useRouter();

  const [name, setName] = useState(saved?.name ?? "");
  const [phone, setPhone] = useState(saved?.phone ?? "");
  const [email, setEmail] = useState(saved?.email ?? "");
  const [districtId, setDistrictId] = useState<number | null>(saved?.districtId ?? null);
  const [thanaId, setThanaId] = useState<number | null>(saved?.thanaId ?? null);
  const [addressLine, setAddressLine] = useState(saved?.addressLine ?? "");
  const [note, setNote] = useState("");
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [lastQuote, setQuote] = useState<Quote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [submitting, startSubmit] = useTransition();
  const [otp, setOtp] = useState<{ open: boolean; code: string; message: string; devCode?: string; cooldown: number }>({ open: false, code: "", message: "", cooldown: 0 });
  const started = useRef(0);
  const idemKey = useRef<string>("");
  const draftToken = useRef<string>("");
  const formRef = useRef<HTMLFormElement>(null);
  const tracked = useRef(false);

  useEffect(() => {
    started.current = Date.now();
    idemKey.current = uuid();
    draftToken.current = localStorage.getItem(DRAFT_KEY) || uuid();
    localStorage.setItem(DRAFT_KEY, draftToken.current);
  }, []);

  const district = places.find((p) => p.id === districtId) ?? null;
  const items = useMemo(() => lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })), [lines]);
  const itemsKey = JSON.stringify(items);
  const quote = items.length ? lastQuote : null;

  // live price, stock and delivery quote
  useEffect(() => {
    if (!hydrated || !items.length) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      setQuoting(true);
      try {
        const q = await quoteCheckout({ items, districtId, thanaId, couponCode: coupon, phone });
        if (cancelled) return;
        setQuote(q);
        if (coupon && q.couponError) setErrors((e) => ({ ...e, couponCode: q.couponError! }));
        if (!tracked.current) {
          tracked.current = true;
          trackEvent("InitiateCheckout", {
            value: q.subtotal,
            items: q.lines.map((l) => ({ id: l.variantId, name: l.name, price: l.price, quantity: l.quantity, variant: l.label })),
          });
        }
      } catch {
        // keep the last quote
      } finally {
        if (!cancelled) setQuoting(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, itemsKey, districtId, thanaId, coupon]);

  // OTP resend countdown
  useEffect(() => {
    if (otp.cooldown <= 0) return;
    const t = setTimeout(() => setOtp((o) => ({ ...o, cooldown: o.cooldown - 1 })), 1000);
    return () => clearTimeout(t);
  }, [otp.cooldown]);

  const saveDraft = useCallback(() => {
    const p = normalizePhone(phone);
    if (!p || !items.length || !draftToken.current) return;
    void saveCheckoutDraft({ token: draftToken.current, phone: p, name, addressLine, districtId, items });
  }, [phone, name, addressLine, districtId, items]);

  function validate(): Errors {
    const e: Errors = {};
    if (name.trim().length < 2) e.name = "আপনার নাম লিখুন";
    if (!normalizePhone(phone)) e.phone = "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)";
    if (!districtId) e.districtId = "জেলা নির্বাচন করুন";
    else if (district && district.thanas.length > 0 && !thanaId) e.thanaId = "থানা/এলাকা নির্বাচন করুন";
    if (addressLine.trim().length < 6) e.addressLine = "পূর্ণ ঠিকানা লিখুন (বাসা, রোড, এলাকা)";
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e.email = "সঠিক ইমেইল দিন";
    return e;
  }

  function focusFirst(e: Errors) {
    const first = (["name", "phone", "districtId", "thanaId", "addressLine", "email"] as const).find((k) => e[k]);
    if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  }

  function submit(withOtp?: string) {
    const e = validate();
    setErrors(e);
    setFormError(null);
    if (Object.keys(e).length) {
      focusFirst(e);
      return;
    }
    if (!quote?.canOrder) {
      setFormError(quote?.minOrderError ?? "কার্টের সমস্যাগুলো ঠিক করুন।");
      return;
    }
    startSubmit(async () => {
      const r = await placeOrderAction({
        idempotencyKey: idemKey.current,
        name,
        phone,
        email,
        districtId,
        thanaId,
        addressLine,
        note,
        couponCode: coupon ?? "",
        items,
        otp: withOtp,
        elapsedMs: Date.now() - started.current,
        draftToken: draftToken.current,
        acceptTerms: true,
        pageUrl: window.location.href,
      });
      if (r.ok) {
        localStorage.removeItem(DRAFT_KEY);
        clear();
        router.replace(`/order/${r.number}`);
        return;
      }
      if (r.needOtp) {
        setOtp((o) => ({ open: true, code: withOtp ? o.code : "", message: r.message, devCode: r.devCode ?? o.devCode, cooldown: withOtp ? o.cooldown : 60 }));
        return;
      }
      setOtp((o) => ({ ...o, open: false }));
      if (r.field && r.field in ({ name: 1, phone: 1, districtId: 1, thanaId: 1, addressLine: 1, email: 1, couponCode: 1 } as const)) {
        setErrors({ [r.field]: r.message });
        if (r.field === "couponCode") setCoupon(null);
      } else setFormError(r.message);
      if (r.refreshCart) {
        const q = await quoteCheckout({ items, districtId, thanaId, couponCode: coupon, phone });
        setQuote(q);
      }
    });
  }

  if (!hydrated) {
    return <div className="card h-80 animate-pulse bg-white" aria-busy="true" />;
  }
  if (!lines.length) {
    return (
      <div className="card flex flex-col items-center gap-3 px-6 py-16 text-center">
        <ShoppingBag className="size-12 text-kraft" aria-hidden />
        <p className="text-lg font-semibold">আপনার কার্ট খালি</p>
        <Link href="/collections/all" className="btn-green">
          পণ্য দেখুন
        </Link>
      </div>
    );
  }

  const qLine = (variantId: number) => quote?.lines.find((l) => l.variantId === variantId);
  const fieldCls = (k: keyof Errors) => `field ${errors[k] ? "field-error" : ""}`;
  const err = (k: keyof Errors) =>
    errors[k] ? (
      <p id={`${k}-error`} className="mt-1 text-sm text-red-600">
        {errors[k]}
      </p>
    ) : null;

  const totals = (
    <div className="space-y-2 text-[15px]">
      <div className="flex justify-between">
        <span className="text-muted">সাবটোটাল</span>
        <span>{quote ? taka(quote.subtotal) : "—"}</span>
      </div>
      {quote && quote.discount > 0 && (
        <div className="flex justify-between text-green">
          <span>ছাড় ({quote.coupon?.code})</span>
          <span>−{taka(quote.discount)}</span>
        </div>
      )}
      <div className="flex justify-between">
        <span className="text-muted">ডেলিভারি চার্জ{quote?.zone ? ` (${quote.zone.name})` : ""}</span>
        <span>{!districtId ? <span className="text-sm text-muted">জেলা বাছুন</span> : quote ? (quote.deliveryFee === 0 ? <span className="font-semibold text-green">ফ্রি</span> : taka(quote.deliveryFee)) : "—"}</span>
      </div>
      <div className="flex items-center justify-between border-t border-line pt-2 text-lg font-bold">
        <span>মোট</span>
        <span className="flex items-center gap-2 text-orange-dark">
          {quoting && <LoaderCircle className="size-4 animate-spin text-muted" aria-label="হিসাব হচ্ছে" />}
          {quote ? taka(quote.total) : "—"}
        </span>
      </div>
      {quote?.zone && <p className="text-sm text-muted">আনুমানিক ডেলিভারি: {quote.zone.etaText}</p>}
    </div>
  );

  return (
    <>
      <form
        ref={formRef}
        id="checkout"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="grid gap-4 pb-24 lg:grid-cols-[1fr_400px] lg:grid-rows-[auto_1fr] lg:items-start lg:pb-0"
      >
        {/* items */}
        <section className="card lg:col-start-2 lg:row-start-1" aria-labelledby="items-title">
          <h2 id="items-title" className="border-b border-line px-4 py-3 text-lg font-bold">
            আপনার অর্ডার ({bnDigits(lines.reduce((n, l) => n + l.quantity, 0))}টি পণ্য)
          </h2>
          <ul className="divide-y divide-line">
            {lines.map((l) => {
              const q = qLine(l.variantId);
              const price = q?.price ?? l.price;
              return (
                <li key={l.variantId} className="flex gap-3 px-4 py-3">
                  <span className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-cream">{l.image && <Image src={l.image} alt="" fill sizes="64px" className="object-cover" />}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-2 text-[15px] leading-snug font-semibold">
                        {q?.name ?? l.name} <span className="font-normal text-muted">— {q?.label ?? l.label}</span>
                      </p>
                      <button type="button" onClick={() => remove(l.variantId)} className="-mt-1 -mr-1 rounded p-1 text-muted hover:bg-red-50 hover:text-red-600" aria-label={`${l.name} সরান`}>
                        <Trash className="size-4" />
                      </button>
                    </div>
                    {q?.problem === "gone" ? (
                      <p className="mt-1 text-sm font-semibold text-red-600">এই পণ্যটি এখন স্টকে নেই — সরিয়ে দিন</p>
                    ) : (
                      <>
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <Qty size="sm" value={l.quantity} max={Math.min(50, q?.available ?? l.max)} onChange={(n) => setQty(l.variantId, n)} />
                          <span className="font-bold">{taka(price * l.quantity)}</span>
                        </div>
                        {q?.problem === "short" && (
                          <button type="button" onClick={() => setQty(l.variantId, q.available)} className="mt-1 text-left text-sm text-orange-dark underline">
                            মাত্র {bnDigits(q.available)}টি আছে — পরিমাণ {bnDigits(q.available)} করুন
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {/* delivery details */}
        <section className="card space-y-4 p-4 sm:p-5 lg:col-start-1 lg:row-span-2 lg:row-start-1" aria-labelledby="delivery-title">
          <h2 id="delivery-title" className="text-lg font-bold">
            ডেলিভারি তথ্য
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label">
                আপনার নাম <span className="text-red-600">*</span>
              </span>
              <input
                name="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onBlur={saveDraft}
                autoComplete="name"
                className={fieldCls("name")}
                aria-invalid={!!errors.name}
                aria-describedby={errors.name ? "name-error" : undefined}
              />
              {err("name")}
            </label>
            <label className="block">
              <span className="label">
                মোবাইল নম্বর <span className="text-red-600">*</span>
              </span>
              <span className="flex">
                <span className="grid place-items-center rounded-l-lg border border-r-0 border-line bg-cream px-3 text-sm text-muted">+88</span>
                <input
                  name="phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  onBlur={saveDraft}
                  inputMode="tel"
                  autoComplete="tel-national"
                  placeholder="01XXXXXXXXX"
                  maxLength={18}
                  className={`${fieldCls("phone")} rounded-l-none`}
                  aria-invalid={!!errors.phone}
                  aria-describedby={errors.phone ? "phone-error" : "phone-help"}
                />
              </span>
              {err("phone") ?? (
                <p id="phone-help" className="mt-1 text-xs text-muted">
                  অর্ডার নিশ্চিত করতে এই নম্বরে ফোন করা হবে
                </p>
              )}
            </label>
            <label className="block">
              <span className="label">
                জেলা <span className="text-red-600">*</span>
              </span>
              <select
                name="districtId"
                value={districtId ?? ""}
                onChange={(e) => {
                  setDistrictId(e.target.value ? Number(e.target.value) : null);
                  setThanaId(null);
                  setErrors((x) => ({ ...x, districtId: undefined, thanaId: undefined }));
                }}
                className={fieldCls("districtId")}
                aria-invalid={!!errors.districtId}
                aria-describedby={errors.districtId ? "districtId-error" : undefined}
              >
                <option value="">জেলা নির্বাচন করুন</option>
                {places.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.bnName} ({p.name})
                  </option>
                ))}
              </select>
              {err("districtId")}
            </label>
            {district && district.thanas.length > 0 ? (
              <label className="block">
                <span className="label">
                  থানা / এলাকা <span className="text-red-600">*</span>
                </span>
                <select
                  name="thanaId"
                  value={thanaId ?? ""}
                  onChange={(e) => {
                    setThanaId(e.target.value ? Number(e.target.value) : null);
                    setErrors((x) => ({ ...x, thanaId: undefined }));
                  }}
                  className={fieldCls("thanaId")}
                  aria-invalid={!!errors.thanaId}
                  aria-describedby={errors.thanaId ? "thanaId-error" : undefined}
                >
                  <option value="">থানা নির্বাচন করুন</option>
                  {district.thanas.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.bnName}
                    </option>
                  ))}
                </select>
                {err("thanaId")}
              </label>
            ) : (
              <div className="hidden sm:block" />
            )}
          </div>
          <label className="block">
            <span className="label">
              পূর্ণ ঠিকানা <span className="text-red-600">*</span>
            </span>
            <textarea
              name="addressLine"
              value={addressLine}
              onChange={(e) => setAddressLine(e.target.value)}
              onBlur={saveDraft}
              rows={2}
              maxLength={300}
              autoComplete="street-address"
              placeholder="বাসা/ফ্ল্যাট নম্বর, রোড, এলাকা, কাছের পরিচিত জায়গা"
              className={fieldCls("addressLine")}
              aria-invalid={!!errors.addressLine}
              aria-describedby={errors.addressLine ? "addressLine-error" : undefined}
            />
            {err("addressLine")}
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label">
                ইমেইল <span className="font-normal text-muted">(ঐচ্ছিক)</span>
              </span>
              <input name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className={fieldCls("email")} />
              {err("email")}
            </label>
            <label className="block">
              <span className="label">
                বিশেষ নির্দেশনা <span className="font-normal text-muted">(ঐচ্ছিক)</span>
              </span>
              <input name="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="যেমন: বিকেলে ডেলিভারি দিন" className="field" />
            </label>
          </div>
          <div className="flex items-start gap-3 rounded-lg border-2 border-green bg-green-50 p-3">
            <Banknote className="mt-0.5 size-6 shrink-0 text-green" aria-hidden />
            <div>
              <p className="font-semibold text-green">ক্যাশ অন ডেলিভারি</p>
              <p className="text-sm text-muted">পণ্য হাতে পেয়ে, দেখে তারপর টাকা দিন। আগে কোনো টাকা লাগবে না।</p>
            </div>
          </div>
        </section>

        {/* coupon + totals */}
        <section className="card space-y-4 p-4 lg:sticky lg:top-32 lg:col-start-2 lg:row-start-2" aria-labelledby="total-title">
          <h2 id="total-title" className="sr-only">
            মোট হিসাব
          </h2>
          {coupon && !errors.couponCode ? (
            <div className="flex items-center justify-between rounded-lg bg-green-50 px-3 py-2 text-sm text-green">
              <span className="flex items-center gap-2">
                <BadgePercent className="size-4" aria-hidden /> কুপন <b>{coupon}</b> যোগ হয়েছে
              </span>
              <button type="button" onClick={() => setCoupon(null)} className="rounded p-1 hover:bg-white" aria-label="কুপন সরান">
                <X className="size-4" />
              </button>
            </div>
          ) : (
            <div>
              <label htmlFor="coupon" className="label">
                কুপন কোড
              </label>
              <div className="flex gap-2">
                <input
                  id="coupon"
                  name="couponCode"
                  value={couponInput}
                  onChange={(e) => {
                    setCouponInput(e.target.value.toUpperCase());
                    setErrors((x) => ({ ...x, couponCode: undefined }));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (couponInput.trim()) setCoupon(couponInput.trim());
                    }
                  }}
                  className={`${fieldCls("couponCode")} uppercase`}
                  autoComplete="off"
                  aria-invalid={!!errors.couponCode}
                  aria-describedby={errors.couponCode ? "couponCode-error" : undefined}
                />
                <button type="button" onClick={() => couponInput.trim() && setCoupon(couponInput.trim())} className="btn-outline shrink-0 px-4">
                  প্রয়োগ
                </button>
              </div>
              {err("couponCode")}
            </div>
          )}
          {totals}
          {quote?.minOrderError && <p className="text-sm text-red-600">{quote.minOrderError}</p>}
          {formError && (
            <p className="flex gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> {formError}
            </p>
          )}
          <button type="submit" disabled={submitting || !quote} className="btn-orange hidden w-full py-3.5 text-lg lg:flex">
            {submitting ? <LoaderCircle className="size-5 animate-spin" /> : <LockKeyhole className="size-5" />}
            অর্ডার নিশ্চিত করুন {quote ? `— ${taka(quote.total)}` : ""}
          </button>
          <p className="text-xs leading-5 text-muted">
            অর্ডার করে আপনি আমাদের{" "}
            <Link href="/pages/terms" className="text-green underline" target="_blank">
              শর্তাবলি
            </Link>{" "}
            ও{" "}
            <Link href="/pages/refund" className="text-green underline" target="_blank">
              রিটার্ন নীতি
            </Link>{" "}
            মেনে নিচ্ছেন।
          </p>
          {quote && quote.deliveryFee > 0 && (
            <p className="flex items-center gap-2 text-xs text-muted">
              <Truck className="size-4" aria-hidden /> ডেলিভারি চার্জ এলাকা ও ওজন অনুযায়ী
            </p>
          )}
        </section>
      </form>

      {/* phone sticky bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white px-3 pt-2 pb-[max(10px,env(safe-area-inset-bottom))] shadow-pop lg:hidden">
        <button type="submit" form="checkout" disabled={submitting || !quote} className="btn-orange w-full py-3.5 text-base">
          {submitting ? <LoaderCircle className="size-5 animate-spin" /> : <LockKeyhole className="size-5" />}
          অর্ডার নিশ্চিত করুন {quote ? `— ${taka(quote.total)}` : ""}
        </button>
      </div>

      {otp.open && (
        <div className="fixed inset-0 z-50 grid place-items-end sm:place-items-center" role="dialog" aria-modal="true" aria-labelledby="otp-title">
          <button className="absolute inset-0 bg-ink/50" onClick={() => setOtp((o) => ({ ...o, open: false }))} aria-label="বন্ধ করুন" tabIndex={-1} />
          <form
            className="animate-fade relative w-full max-w-sm rounded-t-2xl bg-white p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:rounded-2xl"
            onSubmit={(e) => {
              e.preventDefault();
              if (otp.code.replace(/\D/g, "").length === 6) submit(otp.code);
            }}
          >
            <button type="button" onClick={() => setOtp((o) => ({ ...o, open: false }))} className="absolute top-3 right-3 rounded p-1.5 hover:bg-black/5" aria-label="বন্ধ করুন">
              <X className="size-5" />
            </button>
            <h2 id="otp-title" className="text-lg font-bold">
              মোবাইল নম্বর যাচাই
            </h2>
            <p className="mt-1 text-sm text-muted">{otp.message}</p>
            <input
              autoFocus
              value={otp.code}
              onChange={(e) => setOtp((o) => ({ ...o, code: e.target.value.replace(/[^\d০-৯]/g, "").slice(0, 6) }))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="৬ সংখ্যার কোড"
              className="field mt-4 text-center text-2xl tracking-[0.4em] placeholder:text-base placeholder:tracking-normal"
              aria-label="এসএমএস কোড"
            />
            {otp.devCode && <p className="mt-2 text-center text-xs text-muted">ডেভেলপমেন্ট মোড — কোড: {otp.devCode}</p>}
            <button disabled={submitting || otp.code.length < 6} className="btn-orange mt-4 w-full py-3">
              {submitting ? <LoaderCircle className="size-5 animate-spin" /> : null} যাচাই করে অর্ডার করুন
            </button>
            <div className="mt-3 text-center text-sm">
              {otp.cooldown > 0 ? (
                <span className="text-muted">{bnDigits(otp.cooldown)} সেকেন্ড পরে আবার কোড চাইতে পারবেন</span>
              ) : (
                <button
                  type="button"
                  className="text-green underline"
                  onClick={async () => {
                    const r = await requestCheckoutOtp(phone);
                    setOtp((o) => ({ ...o, message: r.message, devCode: r.devCode ?? o.devCode, cooldown: r.ok ? 60 : r.retryAfter ?? 60 }));
                  }}
                >
                  আবার কোড পাঠান
                </button>
              )}
            </div>
            {hotline && (
              <p className="mt-3 text-center text-xs text-muted">
                কোড না পেলে কল করুন:{" "}
                <a href={`tel:${hotline}`} className="text-green underline">
                  {bnDigits(hotline)}
                </a>
              </p>
            )}
          </form>
        </div>
      )}
    </>
  );
}
