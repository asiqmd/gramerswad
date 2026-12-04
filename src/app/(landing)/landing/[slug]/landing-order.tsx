"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Banknote, Info, LoaderCircle, LockKeyhole, Phone } from "lucide-react";
import { Qty } from "@/components/shop/qty";
import { OTP_CLOSED, OtpDialog, type OtpState } from "@/components/shop/otp-dialog";
import { normalizePhone } from "@/lib/phone";
import { savePercent, taka } from "@/lib/money";
import { bnDigits } from "@/lib/bn";
import { trackEvent } from "@/lib/analytics-client";
import type { Place } from "@/lib/catalog";
import type { SavedDelivery } from "@/lib/saved-delivery";
import { placeOrderAction, quoteCheckout, saveCheckoutDraft, type Quote } from "@/app/(shop)/checkout/actions";

type V = { id: number; label: string; price: number; compareAtPrice: number | null; available: number };
type Errors = Partial<Record<"name" | "phone" | "districtId" | "thanaId" | "addressLine", string>>;

const DRAFT_KEY = "gs-landing-token";
const uuid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`);

/** The whole purchase on one card: size, quantity, address, total, order. Cash on delivery. */
export function LandingOrder({
  landingPageId,
  product,
  variants,
  defaultVariantId,
  places,
  saved,
  hotline,
  ctaText,
}: {
  landingPageId: number;
  product: { id: number; name: string; image: string | null };
  variants: V[];
  defaultVariantId: number | null;
  places: Place[];
  saved: SavedDelivery;
  hotline: string;
  ctaText: string;
}) {
  const router = useRouter();
  const [variantId, setVariantId] = useState<number | null>(defaultVariantId);
  const [qty, setQty] = useState(1);
  const [name, setName] = useState(saved?.name ?? "");
  const [phone, setPhone] = useState(saved?.phone ?? "");
  const [districtId, setDistrictId] = useState<number | null>(saved?.districtId ?? null);
  const [thanaId, setThanaId] = useState<number | null>(saved?.thanaId ?? null);
  const [addressLine, setAddressLine] = useState(saved?.addressLine ?? "");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [submitting, startSubmit] = useTransition();
  const [otp, setOtp] = useState<OtpState>(OTP_CLOSED);
  const started = useRef(0);
  const idemKey = useRef("");
  const draftToken = useRef("");
  const formRef = useRef<HTMLFormElement>(null);
  const tracked = useRef(false);

  useEffect(() => {
    started.current = Date.now();
    idemKey.current = uuid();
    draftToken.current = localStorage.getItem(DRAFT_KEY) || uuid();
    localStorage.setItem(DRAFT_KEY, draftToken.current);
  }, []);

  const variant = variants.find((v) => v.id === variantId) ?? null;
  const maxQty = Math.max(1, Math.min(20, variant?.available ?? 1));
  const quantity = Math.min(qty, maxQty);
  const district = places.find((p) => p.id === districtId) ?? null;
  const itemsKey = variant ? `${variant.id}x${quantity}` : "";

  // live price, stock and delivery fee
  useEffect(() => {
    if (!variant) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      setQuoting(true);
      try {
        const q = await quoteCheckout({ items: [{ variantId: variant.id, quantity }], districtId, thanaId, couponCode: null, phone });
        if (!cancelled) setQuote(q);
      } catch {
        // keep the last quote
      } finally {
        if (!cancelled) setQuoting(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsKey, districtId, thanaId]);

  const subtotal = variant ? variant.price * quantity : 0;
  const shownQuote = quote && variant && quote.lines.length === 1 && quote.lines[0].variantId === variant.id && quote.lines[0].quantity === quantity ? quote : null;

  const saveDraft = useCallback(() => {
    const p = normalizePhone(phone);
    if (!p || !variant || !draftToken.current) return;
    void saveCheckoutDraft({ token: draftToken.current, phone: p, name, addressLine, districtId, items: [{ variantId: variant.id, quantity }] });
  }, [phone, name, addressLine, districtId, variant, quantity]);

  function startedCheckout() {
    if (tracked.current || !variant) return;
    tracked.current = true;
    trackEvent("InitiateCheckout", { value: subtotal, items: [{ id: variant.id, name: product.name, price: variant.price, quantity, variant: variant.label }] });
  }

  function validate(): Errors {
    const e: Errors = {};
    if (name.trim().length < 2) e.name = "আপনার নাম লিখুন";
    if (!normalizePhone(phone)) e.phone = "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)";
    if (!districtId) e.districtId = "জেলা নির্বাচন করুন";
    else if (district && district.thanas.length > 0 && !thanaId) e.thanaId = "থানা/এলাকা নির্বাচন করুন";
    if (addressLine.trim().length < 6) e.addressLine = "পূর্ণ ঠিকানা লিখুন (বাসা, রোড, এলাকা)";
    return e;
  }

  function submit(withOtp?: string) {
    if (!variant) {
      setFormError("পরিমাণ/সাইজ বেছে নিন");
      return;
    }
    const e = validate();
    setErrors(e);
    setFormError(null);
    if (Object.keys(e).length) {
      const first = (["name", "phone", "districtId", "thanaId", "addressLine"] as const).find((k) => e[k]);
      if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    if (shownQuote && !shownQuote.canOrder) {
      const line = shownQuote.lines[0];
      setFormError(shownQuote.minOrderError ?? (line?.problem === "short" ? `মাত্র ${bnDigits(line.available)}টি আছে` : "এই মুহূর্তে অর্ডার নেওয়া যাচ্ছে না।"));
      return;
    }
    startedCheckout();
    startSubmit(async () => {
      const r = await placeOrderAction({
        idempotencyKey: idemKey.current,
        name,
        phone,
        districtId,
        thanaId,
        addressLine,
        couponCode: "",
        items: [{ variantId: variant.id, quantity }],
        otp: withOtp,
        elapsedMs: Date.now() - started.current,
        draftToken: draftToken.current,
        acceptTerms: true,
        pageUrl: window.location.href,
        landingPageId,
      });
      if (r.ok) {
        localStorage.removeItem(DRAFT_KEY);
        router.replace(`/order/${r.number}`);
        return;
      }
      if (r.needOtp) {
        setOtp((o) => ({ open: true, code: withOtp ? o.code : "", message: r.message, devCode: r.devCode ?? o.devCode, cooldown: withOtp ? o.cooldown : 60 }));
        return;
      }
      setOtp((o) => ({ ...o, open: false }));
      if (r.field && r.field in ({ name: 1, phone: 1, districtId: 1, thanaId: 1, addressLine: 1 } as const)) setErrors({ [r.field]: r.message });
      else setFormError(r.message);
      if (r.refreshCart) router.refresh();
    });
  }

  const fieldCls = (k: keyof Errors) => `field ${errors[k] ? "field-error" : ""}`;
  const err = (k: keyof Errors) =>
    errors[k] ? (
      <p id={`lp-${k}-error`} className="mt-1 text-sm text-red-600">
        {errors[k]}
      </p>
    ) : null;

  if (!variants.some((v) => v.available > 0)) {
    return (
      <section id="order" className="scroll-mt-20 rounded-2xl border-2 border-line bg-white p-5 text-center">
        <p className="text-lg font-bold">এই মুহূর্তে স্টক শেষ</p>
        <p className="mt-1 text-sm text-muted">নতুন স্টক এলে জানতে বা আগাম অর্ডার দিতে ফোন করুন।</p>
        {hotline && (
          <a href={`tel:${hotline}`} className="btn-green mt-4 w-full py-3">
            <Phone className="size-5" /> {bnDigits(hotline)}
          </a>
        )}
      </section>
    );
  }

  const total = shownQuote?.total;
  return (
    <>
      <form
        ref={formRef}
        id="order"
        noValidate
        onFocus={startedCheckout}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="scroll-mt-20 overflow-hidden rounded-2xl border-2 border-orange bg-white shadow-[0_12px_40px_-12px_rgba(29,90,44,.25)]"
        aria-labelledby="order-title"
      >
        <div className="flex items-center gap-3 bg-orange px-4 py-3 text-white">
          {product.image && (
            <span className="relative size-11 shrink-0 overflow-hidden rounded-lg bg-white">
              <Image src={product.image} alt="" fill sizes="44px" className="object-cover" />
            </span>
          )}
          <div className="min-w-0">
            <h2 id="order-title" className="text-lg leading-tight font-extrabold">
              এখনই অর্ডার করুন
            </h2>
            <p className="text-sm text-white/90">নাম, নম্বর আর ঠিকানা দিন — টাকা দেবেন পণ্য হাতে পেয়ে</p>
          </div>
        </div>

        <div className="space-y-4 p-4">
          {/* size */}
          <fieldset>
            <legend className="label">পরিমাণ বেছে নিন</legend>
            <div className="grid grid-cols-2 gap-2">
              {variants.map((v) => {
                const out = v.available <= 0;
                const sel = v.id === variantId;
                const off = savePercent(v.price, v.compareAtPrice);
                return (
                  <label
                    key={v.id}
                    className={`relative flex cursor-pointer flex-col rounded-xl border-2 px-3 py-2.5 transition ${sel ? "border-green bg-green-50" : "border-line hover:border-green/50"} ${out ? "cursor-not-allowed opacity-50" : ""}`}
                  >
                    <input type="radio" name="variant" value={v.id} checked={sel} disabled={out} onChange={() => setVariantId(v.id)} className="sr-only" />
                    <span className="font-bold">{v.label}</span>
                    <span className="text-[15px] font-semibold text-orange-dark">
                      {taka(v.price)} {v.compareAtPrice && v.compareAtPrice > v.price && <span className="text-xs font-normal text-muted line-through">{taka(v.compareAtPrice)}</span>}
                    </span>
                    {out ? <span className="text-xs text-red-600">স্টক শেষ</span> : off > 0 && <span className="absolute -top-2 right-2 rounded-full bg-orange px-1.5 text-[11px] font-bold text-white">{bnDigits(off)}% ছাড়</span>}
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="flex items-center justify-between gap-3">
            <Qty value={quantity} max={maxQty} onChange={setQty} />
            <span className="text-right">
              <span className="block text-xs text-muted">দাম</span>
              <span className="text-lg font-bold">{taka(subtotal)}</span>
            </span>
          </div>

          {/* delivery */}
          <label className="block">
            <span className="label">
              আপনার নাম <span className="text-red-600">*</span>
            </span>
            <input name="name" value={name} onChange={(e) => setName(e.target.value)} onBlur={saveDraft} autoComplete="name" className={fieldCls("name")} aria-invalid={!!errors.name} aria-describedby={errors.name ? "lp-name-error" : undefined} />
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
                aria-describedby={errors.phone ? "lp-phone-error" : undefined}
              />
            </span>
            {err("phone")}
          </label>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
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
                aria-describedby={errors.districtId ? "lp-districtId-error" : undefined}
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
            {district && district.thanas.length > 0 && (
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
                  aria-describedby={errors.thanaId ? "lp-thanaId-error" : undefined}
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
              placeholder="বাসা/ফ্ল্যাট নম্বর, রোড, এলাকা"
              className={fieldCls("addressLine")}
              aria-invalid={!!errors.addressLine}
              aria-describedby={errors.addressLine ? "lp-addressLine-error" : undefined}
            />
            {err("addressLine")}
          </label>

          {/* totals */}
          <div className="space-y-1.5 rounded-xl bg-cream/60 p-3 text-[15px]">
            <div className="flex justify-between">
              <span className="text-muted">
                {product.name} {variant ? `(${variant.label} × ${bnDigits(quantity)})` : ""}
              </span>
              <span>{taka(subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">ডেলিভারি চার্জ{shownQuote?.zone ? ` (${shownQuote.zone.name})` : ""}</span>
              <span>
                {!districtId ? (
                  <span className="text-sm text-muted">জেলা বাছুন</span>
                ) : shownQuote ? (
                  shownQuote.deliveryFee === 0 ? (
                    <span className="font-semibold text-green">ফ্রি</span>
                  ) : (
                    taka(shownQuote.deliveryFee)
                  )
                ) : (
                  "—"
                )}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-line pt-1.5 text-lg font-bold">
              <span>মোট</span>
              <span className="flex items-center gap-2 text-orange-dark">
                {quoting && <LoaderCircle className="size-4 animate-spin text-muted" aria-label="হিসাব হচ্ছে" />}
                {total != null && districtId ? taka(total) : taka(subtotal)}
              </span>
            </div>
            {shownQuote?.zone && districtId && <p className="text-xs text-muted">আনুমানিক ডেলিভারি: {shownQuote.zone.etaText}</p>}
          </div>

          <p className="flex items-center gap-2 text-sm font-semibold text-green">
            <Banknote className="size-5 shrink-0" aria-hidden /> ক্যাশ অন ডেলিভারি — আগে কোনো টাকা লাগবে না
          </p>

          {formError && (
            <p className="flex gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> {formError}
            </p>
          )}

          <button type="submit" disabled={submitting} className="btn-orange w-full py-4 text-lg">
            {submitting ? <LoaderCircle className="size-5 animate-spin" /> : <LockKeyhole className="size-5" />}
            {ctaText} {total != null && districtId ? `— ${taka(total)}` : ""}
          </button>
          <p className="text-center text-xs leading-5 text-muted">
            অর্ডার করে আপনি আমাদের{" "}
            <Link href="/pages/terms" className="text-green underline" target="_blank">
              শর্তাবলি
            </Link>{" "}
            ও{" "}
            <Link href="/pages/refund" className="text-green underline" target="_blank">
              রিটার্ন নীতি
            </Link>{" "}
            মেনে নিচ্ছেন। অর্ডারের পর আমরা ফোন করে নিশ্চিত করব।
          </p>
        </div>
      </form>

      <OtpDialog otp={otp} setOtp={setOtp} phone={phone} hotline={hotline} submitting={submitting} onVerify={(code) => submit(code)} />
    </>
  );
}
