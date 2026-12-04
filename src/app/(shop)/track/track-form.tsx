"use client";

import { useActionState } from "react";
import { ChevronDown, LoaderCircle, Search } from "lucide-react";
import { trackOrder, type TrackState } from "./actions";
import { OrderDetails, StatusBadge } from "@/components/shop/order-view";
import type { PublicOrder } from "@/lib/order-public";
import { taka } from "@/lib/money";
import { bnDigits } from "@/lib/bn";

const day = (iso: string) => new Date(iso).toLocaleDateString("bn-BD", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Dhaka" });

export function TrackForm({ recent }: { recent: string[] }) {
  const [state, action, pending] = useActionState<TrackState, FormData>(trackOrder, null);
  return (
    <div className="space-y-5">
      <form action={action} className="card space-y-3 p-4 sm:p-5">
        <label htmlFor="track-q" className="label">
          অর্ডার নম্বর বা মোবাইল নম্বর
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            id="track-q"
            name="q"
            required
            defaultValue={state?.query ?? ""}
            placeholder="GS-261204-0001 অথবা 01XXXXXXXXX"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            aria-invalid={state ? !state.ok : undefined}
            aria-describedby="track-hint"
            className="field min-w-0 flex-1 text-lg"
          />
          <button disabled={pending} className="btn-green h-[50px] px-6">
            {pending ? <LoaderCircle className="size-4 animate-spin" /> : <Search className="size-4" />} ট্র্যাক করুন
          </button>
        </div>
        <p id="track-hint" className="text-sm text-muted">
          মোবাইল নম্বর দিলে ওই নম্বরের সব অর্ডার দেখাবে, সবচেয়ে নতুনটি সবার উপরে।
        </p>
        {recent.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">এই ডিভাইস থেকে করা অর্ডার:</span>
            {recent.slice(0, 5).map((n) => (
              <button key={n} name="q" value={n} formNoValidate disabled={pending} className="rounded-full border border-line px-3 py-1 font-mono text-xs hover:border-green hover:text-green">
                {n}
              </button>
            ))}
          </div>
        )}
        {state && !state.ok && (
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
            {state.message}
          </p>
        )}
      </form>

      <div aria-live="polite">
        {state?.ok && state.kind === "order" && (
          <section>
            <h2 className="mb-3 text-lg font-bold">
              অর্ডার <span className="font-mono">{state.order.number}</span>
            </h2>
            <OrderDetails o={state.order} />
          </section>
        )}
        {state?.ok && state.kind === "phone" && <PhoneOrders key={state.query} phone={state.phone} count={state.count} orders={state.orders} />}
      </div>
    </div>
  );
}

function PhoneOrders({ phone, count, orders }: { phone: string; count: number; orders: PublicOrder[] }) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-lg font-bold">
          {bnDigits(phone)} নম্বরে মোট {bnDigits(count)}টি অর্ডার
        </h2>
        <p className="text-sm text-muted">
          সবচেয়ে নতুন অর্ডার সবার উপরে{count > orders.length ? ` · সর্বশেষ ${bnDigits(orders.length)}টি দেখানো হচ্ছে` : ""}। অর্ডারে চাপ দিলে বিস্তারিত দেখবেন।
        </p>
      </div>
      <ul className="space-y-2.5">
        {orders.map((o, i) => (
          <li key={o.number}>
            <details open={i === 0} className="group card overflow-hidden open:border-green">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 p-4 hover:bg-cream/60 [&::-webkit-details-marker]:hidden">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold">{o.number}</span>
                    {i === 0 && <span className="rounded bg-green px-1.5 py-0.5 text-[11px] font-semibold text-white">সর্বশেষ</span>}
                  </p>
                  <p className="line-clamp-1 text-sm text-muted">
                    {day(o.createdAt)} · {o.items.map((it) => it.name).join(", ")}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <StatusBadge status={o.status} />
                    <p className="mt-1 font-bold">{taka(o.total)}</p>
                  </div>
                  <ChevronDown className="size-5 text-muted transition-transform group-open:rotate-180" aria-hidden />
                </div>
              </summary>
              <div className="border-t border-line bg-cream/40 p-3 sm:p-4">
                <OrderDetails o={o} />
              </div>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}
