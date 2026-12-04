import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ProductCard as Card } from "@/lib/catalog";
import { ProductCard } from "./product-card";

/** Section title + products. Scrolls sideways on phones, grid from tablet up. */
export function Rail({ title, href, items }: { title: string; href?: string; items: Card[] }) {
  return (
    <section className="container-x mt-8 sm:mt-10">
      <div className="mb-3 flex items-end justify-between gap-3">
        <h2 className="relative pl-3 text-xl font-bold text-ink before:absolute before:top-1 before:bottom-1 before:left-0 before:w-1 before:rounded before:bg-orange sm:text-2xl">
          {title}
        </h2>
        {href && (
          <Link href={href} className="flex shrink-0 items-center gap-1 text-sm font-semibold text-green hover:underline">
            সব দেখুন <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
      </div>
      <div className="scrollbar-none -mx-3 flex snap-x gap-2.5 overflow-x-auto px-3 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:px-0 md:grid-cols-4 xl:grid-cols-5">
        {items.map((p) => (
          <div key={p.id} className="w-[46%] shrink-0 snap-start sm:w-auto">
            <ProductCard p={p} />
          </div>
        ))}
      </div>
    </section>
  );
}
