"use client";

import { useActionState } from "react";
import { LoaderCircle, Search } from "lucide-react";
import { trackOrder, type TrackState } from "./actions";
import { OrderDetails } from "@/components/shop/order-view";

export function TrackForm({ recent }: { recent: string[] }) {
  const [state, action, pending] = useActionState<TrackState, FormData>(trackOrder, null);
  return (
    <div className="space-y-5">
      <form action={action} className="card grid gap-3 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:p-5">
        <label className="block">
          <span className="label">অর্ডার নম্বর</span>
          <input
            name="number"
            required
            defaultValue={recent[0] ?? ""}
            list="recent-orders"
            placeholder="GS-261204-0001"
            autoCapitalize="characters"
            className="field font-mono uppercase"
          />
          <datalist id="recent-orders">
            {recent.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        </label>
        <label className="block">
          <span className="label">মোবাইল নম্বর</span>
          <input name="phone" required inputMode="tel" autoComplete="tel-national" placeholder="01XXXXXXXXX" className="field" />
        </label>
        <button disabled={pending} className="btn-green h-[46px]">
          {pending ? <LoaderCircle className="size-4 animate-spin" /> : <Search className="size-4" />} ট্র্যাক করুন
        </button>
        {state && !state.ok && (
          <p className="text-sm text-red-600 sm:col-span-3" role="alert">
            {state.message}
          </p>
        )}
      </form>
      {state?.ok && (
        <div aria-live="polite">
          <h2 className="mb-3 text-lg font-bold">
            অর্ডার <span className="font-mono">{state.order.number}</span>
          </h2>
          <OrderDetails o={state.order} />
        </div>
      )}
    </div>
  );
}
