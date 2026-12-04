import Image from "next/image";
import Link from "next/link";
import type { ProductCard as Card } from "@/lib/catalog";
import { savePercent } from "@/lib/money";
import { Badges, Price } from "./price";
import { CardButtons } from "./add-to-cart";

export function ProductCard({ p, priority = false }: { p: Card; priority?: boolean }) {
  const v = p.variants.find((x) => x.available > 0) ?? p.variants[0];
  if (!v) return null;
  const soldOut = p.variants.every((x) => x.available <= 0);
  return (
    <article className="group card flex h-full flex-col overflow-hidden transition hover:shadow-pop">
      <Link href={`/products/${p.slug}`} className="relative block aspect-square overflow-hidden bg-cream">
        {p.image ? (
          <Image
            src={p.image}
            alt={p.name}
            fill
            sizes="(min-width:1280px) 240px, (min-width:768px) 25vw, 50vw"
            className={`object-cover transition duration-300 group-hover:scale-[1.04] ${soldOut ? "opacity-60 grayscale-[40%]" : ""}`}
            priority={priority}
          />
        ) : null}
        <Badges className="absolute top-2 left-2" p={{ ...p, save: savePercent(v.price, v.compareAtPrice) }} />
        {soldOut && <span className="absolute right-2 bottom-2 rounded-md bg-ink/80 px-2 py-0.5 text-xs font-semibold text-white">স্টক শেষ</span>}
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-2.5 sm:p-3">
        <Link href={`/products/${p.slug}`} className="line-clamp-2 min-h-[2.75em] text-[14px] leading-snug font-semibold text-ink hover:text-green sm:text-[15px]">
          {p.name}
          <span className="font-normal text-muted"> — {v.label}</span>
        </Link>
        <div className="mt-auto">
          <Price price={v.price} compareAt={v.compareAtPrice} />
          {p.variants.length > 1 && <p className="text-xs text-muted">{p.variants.length}টি সাইজ</p>}
        </div>
        <CardButtons
          payload={{
            productId: p.id,
            slug: p.slug,
            name: p.name,
            image: p.image,
            variant: { id: v.id, label: v.label, price: v.price, compareAtPrice: v.compareAtPrice, available: v.available },
          }}
        />
      </div>
    </article>
  );
}

export function ProductGrid({ items, priorityCount = 0, wide = false }: { items: Card[]; priorityCount?: number; wide?: boolean }) {
  return (
    <div className={`grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-3 ${wide ? "lg:grid-cols-4 xl:grid-cols-5" : "xl:grid-cols-4"}`}>
      {items.map((p, i) => (
        <ProductCard key={p.id} p={p} priority={i < priorityCount} />
      ))}
    </div>
  );
}
