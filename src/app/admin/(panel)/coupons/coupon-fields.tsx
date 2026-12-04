"use client";

import { useState } from "react";
import { Check, Field } from "@/components/admin/forms";

export type CouponInit = {
  code: string;
  type: string;
  value: number;
  minSubtotal: number;
  maxDiscount: number | null;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
  description: string | null;
};

const tk = (p: number | null | undefined) => (p ? String(p / 100) : "");

export function CouponFields({ c }: { c?: CouponInit }) {
  const [type, setType] = useState(c?.type ?? "FIXED");
  return (
    <>
      <Field label="Code" name="code" defaultValue={c?.code} required placeholder="EID100" className="[&_input]:font-mono [&_input]:uppercase" />
      <fieldset>
        <legend className="label">Discount</legend>
        <div className="grid grid-cols-3 gap-2">
          {[
            ["FIXED", "Fixed ৳"],
            ["PERCENT", "Percent"],
            ["FREE_DELIVERY", "Free delivery"],
          ].map(([v, l]) => (
            <label key={v} className={`cursor-pointer rounded-lg border px-2 py-2 text-center text-sm ${type === v ? "border-green bg-green-50 font-medium text-green" : "border-line"}`}>
              <input type="radio" name="type" value={v} checked={type === v} onChange={() => setType(v)} className="sr-only" />
              {l}
            </label>
          ))}
        </div>
      </fieldset>
      {type === "FIXED" && <Field label="Amount off (৳)" name="amount" inputMode="decimal" defaultValue={c?.type === "FIXED" ? tk(c.value) : ""} required />}
      {type === "PERCENT" && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Percent off" name="percent" type="number" min={1} max={90} defaultValue={c?.type === "PERCENT" ? c.value : ""} required />
          <Field label="Max discount (৳)" name="maxDiscount" inputMode="decimal" defaultValue={tk(c?.maxDiscount)} hint="Optional cap" />
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Minimum order (৳)" name="minSubtotal" inputMode="decimal" defaultValue={tk(c?.minSubtotal)} placeholder="0" />
        <Field label="Uses per customer" name="perCustomerLimit" type="number" min={1} defaultValue={c?.perCustomerLimit ?? ""} placeholder="No limit" />
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Total uses" name="usageLimit" type="number" min={1} defaultValue={c?.usageLimit ?? ""} placeholder="No limit" />
        <Field label="Starts" name="startsAt" type="date" defaultValue={c?.startsAt} />
        <Field label="Ends" name="endsAt" type="date" defaultValue={c?.endsAt} />
      </div>
      <Field label="Note (staff only)" name="description" defaultValue={c?.description ?? ""} placeholder="e.g. Facebook winter campaign" />
      <Check name="isActive" label="Active" defaultChecked={c?.isActive ?? true} />
    </>
  );
}
