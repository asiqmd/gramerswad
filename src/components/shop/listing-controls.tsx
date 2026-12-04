"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { SORTS } from "@/lib/catalog-shared";

export function SortSelect({ value }: { value: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="hidden text-muted sm:inline">সাজান:</span>
      <select
        value={value}
        onChange={(e) => {
          const p = new URLSearchParams(params);
          p.set("sort", e.target.value);
          p.delete("page");
          router.push(`${pathname}?${p}`, { scroll: false });
        }}
        className="h-10 rounded-lg border border-line bg-white px-2 text-sm outline-none focus:border-green"
        aria-label="সাজানোর ধরন"
      >
        {SORTS.map((s) => (
          <option key={s.key} value={s.key}>
            {s.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Price + stock filters. A plain GET form, so it also works before JavaScript loads. */
export function FilterForm({ min, max, inStock, range, keep }: { min?: number; max?: number; inStock: boolean; range: { min: number; max: number }; keep: Record<string, string> }) {
  return (
    <form method="get" className="space-y-4">
      {Object.entries(keep).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <fieldset>
        <legend className="mb-2 text-[15px] font-semibold">দাম (৳)</legend>
        <div className="flex items-center gap-2">
          <input
            name="min"
            type="number"
            inputMode="numeric"
            min={0}
            defaultValue={min ?? ""}
            placeholder={String(Math.floor(range.min / 100))}
            className="field h-10 px-2"
            aria-label="সর্বনিম্ন দাম"
          />
          <span className="text-muted">–</span>
          <input
            name="max"
            type="number"
            inputMode="numeric"
            min={0}
            defaultValue={max ?? ""}
            placeholder={String(Math.ceil(range.max / 100))}
            className="field h-10 px-2"
            aria-label="সর্বোচ্চ দাম"
          />
        </div>
      </fieldset>
      <label className="flex items-center gap-2 text-[15px]">
        <input type="checkbox" name="stock" value="1" defaultChecked={inStock} className="size-4 accent-green" />
        শুধু স্টকে আছে এমন
      </label>
      <button className="btn-green w-full py-2">ফিল্টার করুন</button>
    </form>
  );
}

export function MobileFilters({ children, active }: { children: React.ReactNode; active: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-outline h-10 px-3 py-0 text-sm lg:hidden">
        <SlidersHorizontal className="size-4" /> ফিল্টার{active > 0 ? ` (${active})` : ""}
      </button>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="ফিল্টার">
          <button className="absolute inset-0 bg-ink/45" onClick={() => setOpen(false)} aria-label="বন্ধ করুন" tabIndex={-1} />
          <div className="animate-fade absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-2xl bg-white p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold">ফিল্টার</h2>
              <button onClick={() => setOpen(false)} className="btn-ghost p-2" aria-label="বন্ধ করুন">
                <X className="size-5" />
              </button>
            </div>
            {children}
          </div>
        </div>
      )}
    </>
  );
}
