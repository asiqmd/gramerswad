import Link from "next/link";
import { ArrowRight, ArrowUp, ChevronRight } from "lucide-react";
import type { ProductCard } from "@/lib/catalog";
import { taka } from "@/lib/money";
import { bnDigits } from "@/lib/bn";

const MARKET = ["কৃষক", "ফড়িয়া", "পাইকার", "আড়ত", "দোকান", "আপনি"];
const OURS = ["গ্রাম", "গ্রামের স্বাদ", "আপনার ঘর"];

/**
 * The brand promise on the home page: "গ্রামের স্বাদ, গ্রামের দামে".
 * Left: why the price stays low (fewer hands). Right: a haat price board with live prices.
 */
export function VillagePrice({ items }: { items: ProductCard[] }) {
  return (
    <section className="container-x mt-10 sm:mt-12" aria-labelledby="price-title">
      <div className="grid grid-cols-1 overflow-hidden rounded-2xl bg-green-dark text-cream lg:grid-cols-[1.1fr_1fr]">
        <div className="min-w-0 p-6 sm:p-10">
          <p className="text-sm font-semibold text-orange">আমাদের দামের কথা</p>
          <h2 id="price-title" className="mt-2 text-[32px] leading-[1.15] font-extrabold text-cream sm:text-[44px]" style={{ fontFamily: "var(--font-mark)" }}>
            গ্রামের স্বাদ,
            <br />
            <span className="text-orange">গ্রামের দামে</span>
          </h2>
          <p className="mt-4 max-w-prose text-[15px] leading-7 text-cream/80 sm:text-base">
            শহরের দোকানে পৌঁছাতে একটা পণ্য অনেক হাত ঘোরে, আর প্রতি হাতে দাম একটু করে বাড়ে। আমরা গ্রাম থেকে সরাসরি আপনার ঘরে পাঠাই — তাই স্বাদ যেমন গ্রামের, দামও তেমনই গ্রামের।
          </p>

          <div className="mt-6 space-y-4">
            <Chain label="বাজারের পথ" steps={MARKET} />
            <Chain label="আমাদের পথ" steps={OURS} ours />
          </div>
          <p className="mt-5 text-lg font-bold text-cream">যত কম হাত, তত কম দাম।</p>
        </div>

        <div className="min-w-0 bg-cream p-4 sm:p-8 lg:flex lg:items-center">
          <div className="w-full rounded-xl border-[10px] border-kraft bg-[#22301f] p-4 text-cream shadow-[inset_0_0_40px_rgba(0,0,0,.45)] sm:p-6">
            <div className="flex items-baseline justify-between gap-3 border-b border-dashed border-cream/25 pb-3">
              <h3 className="text-2xl font-extrabold sm:text-[28px]" style={{ fontFamily: "var(--font-mark)" }}>
                হাটের দাম
              </h3>
              <span className="text-sm text-cream/60">আজকের দাম</span>
            </div>
            <ul className="divide-y divide-cream/10">
              {items.map((p) => {
                const v = p.variants.find((x) => x.price === p.minPrice) ?? p.variants[0];
                return (
                  <li key={p.id}>
                    <Link href={`/products/${p.slug}`} className="group flex items-baseline gap-2 py-2.5">
                      <span className="min-w-0 truncate font-semibold group-hover:text-orange">{p.name}</span>
                      {v && <span className="shrink-0 text-sm text-cream/55">{v.label}</span>}
                      <span className="mb-1 min-w-4 flex-1 border-b-2 border-dotted border-cream/25" aria-hidden />
                      <span className="shrink-0 text-lg font-bold text-orange">{taka(v?.price ?? p.minPrice)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <Link href="/collections/all?sort=price-asc" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-cream/85 underline-offset-4 hover:text-orange hover:underline">
              সব পণ্যের দাম দেখুন <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function Chain({ label, steps, ours = false }: { label: string; steps: string[]; ours?: boolean }) {
  return (
    <div>
      <p className={`mb-1.5 text-xs font-semibold tracking-wide ${ours ? "text-leaf-light" : "text-cream/55"}`}>
        {label} · {bnDigits(steps.length - 1)} হাত{ours ? "" : ", প্রতি হাতে দাম বাড়ে"}
      </p>
      <ol className="flex flex-wrap items-center gap-y-1.5" aria-label={`${label}: ${steps.join(" থেকে ")}`}>
        {steps.map((s, i) => {
          const middle = !ours && i > 0 && i < steps.length - 1;
          return (
            <li key={s} className="flex items-center">
              {i > 0 && <ChevronRight className={`mx-0.5 size-4 ${ours ? "text-leaf-light" : "text-cream/35"}`} aria-hidden />}
              <span
                className={`relative rounded-full px-3 py-1 text-sm font-semibold ${
                  ours ? (s === "গ্রামের স্বাদ" ? "bg-orange text-white" : "bg-leaf text-white") : "bg-white/10 text-cream/75"
                }`}
              >
                {s}
                {middle && (
                  <span className="absolute -top-2 -right-1.5 grid size-4 place-items-center rounded-full bg-orange text-white" title="এখানে দাম বাড়ে">
                    <ArrowUp className="size-3" strokeWidth={3} aria-hidden />
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
