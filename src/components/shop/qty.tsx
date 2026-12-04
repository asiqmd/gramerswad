"use client";

import { Minus, Plus } from "lucide-react";
import { bnDigits } from "@/lib/bn";

export function Qty({
  value,
  onChange,
  max = 50,
  min = 1,
  size = "md",
  label = "পরিমাণ",
}: {
  value: number;
  onChange: (n: number) => void;
  max?: number;
  min?: number;
  size?: "sm" | "md";
  label?: string;
}) {
  const h = size === "sm" ? "h-8" : "h-11";
  const w = size === "sm" ? "w-8" : "w-11";
  return (
    <div className={`inline-flex ${h} items-stretch overflow-hidden rounded-lg border border-line bg-white`} role="group" aria-label={label}>
      <button
        type="button"
        className={`${w} grid place-items-center text-ink hover:bg-black/5 disabled:opacity-40`}
        onClick={() => onChange(value - 1)}
        disabled={value <= min}
        aria-label="কমান"
      >
        <Minus className="size-4" />
      </button>
      <output className={`grid min-w-9 place-items-center px-1 text-[15px] font-semibold tabular-nums`} aria-live="polite">
        {bnDigits(value)}
      </output>
      <button
        type="button"
        className={`${w} grid place-items-center text-ink hover:bg-black/5 disabled:opacity-40`}
        onClick={() => onChange(value + 1)}
        disabled={value >= max}
        aria-label="বাড়ান"
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}
