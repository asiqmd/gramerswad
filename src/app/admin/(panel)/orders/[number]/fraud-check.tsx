"use client";

import { useState, useTransition } from "react";
import { LoaderCircle, ShieldQuestion } from "lucide-react";
import { fraudCheckAction } from "../actions";

export function FraudCheck({ phone }: { phone: string }) {
  const [pending, start] = useTransition();
  const [res, setRes] = useState<{ ok: boolean; message: string; data?: { total: number; delivered: number; cancelled: number } } | null>(null);
  const rate = res?.data && res.data.total ? Math.round((res.data.delivered / res.data.total) * 100) : null;
  return (
    <div className="mt-3 rounded-lg border border-dashed border-line p-2.5 text-sm">
      {res?.data ? (
        <div>
          <p className="text-xs text-muted">All couriers (Steadfast check)</p>
          <p className={`font-semibold ${rate != null && rate < 70 ? "text-red-700" : "text-green"}`}>
            {res.data.delivered} of {res.data.total} delivered{rate != null ? ` · ${rate}%` : ""}
          </p>
          {res.data.cancelled > 0 && <p className="text-xs text-muted">{res.data.cancelled} cancelled / returned</p>}
        </div>
      ) : (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setRes(await fraudCheckAction(phone));
            })
          }
          className="flex w-full items-center justify-center gap-1.5 text-sm text-green hover:underline"
        >
          {pending ? <LoaderCircle className="size-4 animate-spin" /> : <ShieldQuestion className="size-4" />} Check delivery history at couriers
        </button>
      )}
      {res && !res.ok && <p className="mt-1 text-xs text-red-700">{res.message}</p>}
    </div>
  );
}
