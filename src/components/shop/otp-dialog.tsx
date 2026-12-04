"use client";

import { useEffect } from "react";
import { LoaderCircle, X } from "lucide-react";
import { bnDigits } from "@/lib/bn";
import { requestCheckoutOtp } from "@/app/(shop)/checkout/actions";

export type OtpState = { open: boolean; code: string; message: string; devCode?: string; cooldown: number };
export const OTP_CLOSED: OtpState = { open: false, code: "", message: "", cooldown: 0 };

/** SMS code step shared by checkout and landing pages. */
export function OtpDialog({
  otp,
  setOtp,
  phone,
  hotline,
  submitting,
  onVerify,
}: {
  otp: OtpState;
  setOtp: (f: (o: OtpState) => OtpState) => void;
  phone: string;
  hotline: string;
  submitting: boolean;
  onVerify: (code: string) => void;
}) {
  // resend countdown
  useEffect(() => {
    if (otp.cooldown <= 0) return;
    const t = setTimeout(() => setOtp((o) => ({ ...o, cooldown: o.cooldown - 1 })), 1000);
    return () => clearTimeout(t);
  }, [otp.cooldown, setOtp]);

  if (!otp.open) return null;
  const close = () => setOtp((o) => ({ ...o, open: false }));
  return (
    <div className="fixed inset-0 z-50 grid place-items-end sm:place-items-center" role="dialog" aria-modal="true" aria-labelledby="otp-title">
      <button className="absolute inset-0 bg-ink/50" onClick={close} aria-label="বন্ধ করুন" tabIndex={-1} />
      <form
        className="animate-fade relative w-full max-w-sm rounded-t-2xl bg-white p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:rounded-2xl"
        onSubmit={(e) => {
          e.preventDefault();
          if (otp.code.replace(/\D/g, "").length === 6) onVerify(otp.code);
        }}
      >
        <button type="button" onClick={close} className="absolute top-3 right-3 rounded p-1.5 hover:bg-black/5" aria-label="বন্ধ করুন">
          <X className="size-5" />
        </button>
        <h2 id="otp-title" className="text-lg font-bold">
          মোবাইল নম্বর যাচাই
        </h2>
        <p className="mt-1 text-sm text-muted">{otp.message}</p>
        <input
          autoFocus
          value={otp.code}
          onChange={(e) => {
            const code = e.target.value.replace(/[^\d০-৯]/g, "").slice(0, 6);
            setOtp((o) => ({ ...o, code }));
          }}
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
                setOtp((o) => ({ ...o, message: r.message, devCode: r.devCode ?? o.devCode, cooldown: r.ok ? 60 : (r.retryAfter ?? 60) }));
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
  );
}
