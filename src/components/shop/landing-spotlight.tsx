import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { LandingCard } from "@/lib/landing";
import { savePercent, taka } from "@/lib/money";
import { bnDigits } from "@/lib/bn";

/** Home page section: every landing page marked "show on home", each card opening its sales page. */
export function LandingSpotlight({ items }: { items: LandingCard[] }) {
  if (!items.length) return null;
  const cols = items.length === 1 ? "" : items.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3";
  return (
    <section className="container-x mt-8 sm:mt-10" aria-labelledby="spotlight-title">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-orange-dark">গ্রামের স্বাদ, গ্রামের দামে</p>
          <h2 id="spotlight-title" className="relative pl-3 text-xl font-bold before:absolute before:top-1 before:bottom-1 before:left-0 before:w-1 before:rounded before:bg-orange sm:text-2xl">
            বিশেষ অফার
          </h2>
        </div>
      </div>
      <ul className={`grid gap-3 sm:gap-4 ${cols}`}>
        {items.map((l) => {
          const off = savePercent(l.price, l.compareAtPrice);
          return (
            <li key={l.slug}>
              <Link
                href={`/landing/${l.slug}`}
                className={`group card flex h-full overflow-hidden transition hover:border-green hover:shadow-pop ${items.length === 1 ? "flex-col sm:flex-row" : "flex-row sm:flex-col"}`}
              >
                <span className={`relative shrink-0 overflow-hidden bg-cream ${items.length === 1 ? "aspect-[4/3] sm:aspect-auto sm:w-1/2" : "w-[38%] sm:aspect-[4/3] sm:w-full"}`}>
                  {l.image && <Image src={l.image} alt="" fill sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 40vw" className="object-cover transition duration-500 group-hover:scale-105" />}
                  {off > 0 && <span className="absolute top-2 left-2 rounded-full bg-orange px-2 py-0.5 text-xs font-bold text-white">{bnDigits(off)}% ছাড়</span>}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1.5 p-3 sm:p-4">
                  {l.badge && <span className="self-start rounded-full bg-green-50 px-2 py-0.5 text-xs font-bold text-green">{l.badge}</span>}
                  <span className="line-clamp-2 text-[16px] leading-snug font-extrabold group-hover:text-green sm:text-lg">{l.title}</span>
                  {l.subtitle && <span className="line-clamp-2 hidden text-sm text-muted sm:block">{l.subtitle}</span>}
                  <span className="mt-auto flex flex-wrap items-baseline gap-x-2 pt-1">
                    <span className="text-lg font-extrabold text-orange-dark">{taka(l.price)}</span>
                    {l.compareAtPrice && l.compareAtPrice > l.price && <span className="text-sm text-muted line-through">{taka(l.compareAtPrice)}</span>}
                    <span className="text-xs text-muted">/ {l.label}</span>
                  </span>
                  <span className="btn-orange mt-1 w-full py-2 text-sm">
                    {l.ctaText} <ArrowRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden />
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
