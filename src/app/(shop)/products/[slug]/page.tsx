import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Banknote, ChevronRight, RotateCcw, Truck } from "lucide-react";
import { getLiveStock, getProduct, getZones } from "@/lib/catalog";
import { getCachedSettings } from "@/lib/settings-cache";
import { Gallery } from "@/components/shop/gallery";
import { BuyBox } from "@/components/shop/buy-box";
import { Reviews, Stars } from "@/components/shop/reviews";
import { Rail } from "@/components/shop/rail";
import { Markdown } from "@/components/markdown";
import { ViewContentTracker } from "@/components/shop/trackers";
import { Badges } from "@/components/shop/price";
import { bnDigits } from "@/lib/bn";
import { savePercent, taka } from "@/lib/money";

export async function generateMetadata({ params }: PageProps<"/products/[slug]">): Promise<Metadata> {
  const p = await getProduct((await params).slug);
  if (!p) return { title: "পাওয়া যায়নি" };
  const v = p.variants[0];
  return {
    title: p.seoTitle || `${p.name} — ${v.label}`,
    description: p.seoDescription || p.shortDescription || `${p.name} কিনুন ${taka(v.price)} এ। সারা দেশে ক্যাশ অন ডেলিভারি।`,
    alternates: { canonical: `/products/${p.slug}` },
    openGraph: { images: p.images[0] ? [p.images[0].url] : undefined, title: p.name },
  };
}

export default async function ProductPage({ params }: PageProps<"/products/[slug]">) {
  const { slug } = await params;
  const p = await getProduct(slug);
  if (!p) notFound();
  const [stock, s, zones] = await Promise.all([getLiveStock(p.id), getCachedSettings(), getZones()]);
  const site = process.env.SITE_URL || "http://localhost:3000";
  const first = p.variants[0];
  const info = [
    ["উৎস", p.origin],
    ["উপাদান", p.ingredients],
    ["মেয়াদ", p.shelfLife],
    ["সংরক্ষণ", p.storage],
    ["বিএসটিআই নম্বর", p.bstiNumber],
    ["ব্র্যান্ড", p.brand?.name],
  ].filter((r): r is [string, string] => !!r[1]);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    image: p.images.map((i) => `${site}${i.url}`),
    description: p.shortDescription ?? p.description.slice(0, 300),
    sku: first.sku,
    brand: p.brand ? { "@type": "Brand", name: p.brand.name } : undefined,
    offers: p.variants.map((v) => ({
      "@type": "Offer",
      sku: v.sku,
      price: (v.price / 100).toFixed(2),
      priceCurrency: "BDT",
      availability: (stock[v.id] ?? 0) > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: `${site}/products/${p.slug}`,
    })),
    ...(p.rating.count ? { aggregateRating: { "@type": "AggregateRating", ratingValue: p.rating.avg.toFixed(1), reviewCount: p.rating.count } } : {}),
  };

  return (
    <div className="pb-28 md:pb-0">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <ViewContentTracker id={first.id} name={p.name} price={first.price} label={first.label} />
      <div className="container-x pt-4 sm:pt-6">
        <nav aria-label="ব্রেডক্রাম্ব" className="mb-4 text-sm text-muted">
          <ol className="flex flex-wrap items-center gap-1">
            <li>
              <Link href="/" className="hover:text-green">
                হোম
              </Link>
            </li>
            {p.category.parent && (
              <li className="flex items-center gap-1">
                <ChevronRight className="size-3.5" aria-hidden />
                <Link href={`/collections/${p.category.parent.slug}`} className="hover:text-green">
                  {p.category.parent.name}
                </Link>
              </li>
            )}
            <li className="flex items-center gap-1">
              <ChevronRight className="size-3.5" aria-hidden />
              <Link href={`/collections/${p.category.slug}`} className="hover:text-green">
                {p.category.name}
              </Link>
            </li>
          </ol>
        </nav>

        <div className="grid gap-6 md:grid-cols-2 lg:gap-10">
          <div className="relative">
            <Gallery images={p.images} name={p.name} />
            <Badges className="absolute top-3 left-3" p={{ ...p, save: savePercent(first.price, first.compareAtPrice) }} />
          </div>
          <div className="space-y-5">
            <div>
              <h1 className="text-2xl leading-tight font-extrabold sm:text-3xl">{p.name}</h1>
              {p.nameEn && <p className="text-sm text-muted">{p.nameEn}</p>}
              {p.rating.count > 0 && (
                <a href="#reviews" className="mt-1 inline-flex items-center gap-2 text-sm text-muted hover:text-green">
                  <Stars value={p.rating.avg} /> {bnDigits(p.rating.count)}টি রিভিউ
                </a>
              )}
            </div>
            {p.shortDescription && <p className="text-[15px] leading-7 text-muted">{p.shortDescription}</p>}

            <BuyBox
              product={{ id: p.id, slug: p.slug, name: p.name, image: p.images[0]?.url ?? null }}
              variants={p.variants.map((v) => ({ id: v.id, label: v.label, price: v.price, compareAtPrice: v.compareAtPrice }))}
              stock={stock}
              hotline={s.hotline}
              whatsapp={s.whatsapp}
            />

            {p.isCombo && p.variants[0].components.length > 0 && (
              <div className="card p-4">
                <h2 className="mb-2 text-[15px] font-bold">এই কম্বোতে যা থাকছে</h2>
                <ul className="space-y-1.5 text-[15px]">
                  {p.variants[0].components.map((c) => (
                    <li key={c.slug + c.label} className="flex items-center gap-2">
                      <span className="grid size-6 place-items-center rounded-full bg-green-50 text-xs font-bold text-green">{bnDigits(c.quantity)}×</span>
                      <Link href={`/products/${c.slug}`} className="hover:text-green hover:underline">
                        {c.name}
                      </Link>
                      <span className="text-muted">— {c.label}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <ul className="card divide-y divide-line text-sm">
              <li className="flex gap-3 p-3">
                <Truck className="mt-0.5 size-5 shrink-0 text-green" aria-hidden />
                <div>
                  <p className="font-semibold">{p.freeDelivery ? "এই পণ্যে ফ্রি ডেলিভারি" : "ডেলিভারি চার্জ"}</p>
                  {!p.freeDelivery && (
                    <p className="text-muted">
                      {zones.map((z) => `${z.name} ${taka(z.baseFee)}`).join(" · ")}
                      {zones[0] && ` (${bnDigits(zones[0].baseWeightGrams / 1000)} কেজি পর্যন্ত)`}
                    </p>
                  )}
                  {s.freeDeliveryThreshold > 0 && !p.freeDelivery && <p className="text-green">{taka(s.freeDeliveryThreshold)} বা বেশি অর্ডারে ফ্রি ডেলিভারি</p>}
                </div>
              </li>
              <li className="flex gap-3 p-3">
                <Banknote className="mt-0.5 size-5 shrink-0 text-green" aria-hidden />
                <div>
                  <p className="font-semibold">ক্যাশ অন ডেলিভারি</p>
                  <p className="text-muted">পণ্য হাতে পেয়ে, দেখে টাকা দিন</p>
                </div>
              </li>
              <li className="flex gap-3 p-3">
                <RotateCcw className="mt-0.5 size-5 shrink-0 text-green" aria-hidden />
                <div>
                  <p className="font-semibold">সহজ রিটার্ন</p>
                  <p className="text-muted">
                    ভাঙা বা ভুল পণ্য ডেলিভারির সময়ই ফেরত দিন।{" "}
                    <Link href="/pages/refund" className="text-green underline">
                      বিস্তারিত
                    </Link>
                  </p>
                </div>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_340px]">
          <section>
            <h2 className="mb-3 text-xl font-bold">পণ্যের বিবরণ</h2>
            <div className="card p-4 sm:p-6">
              <Markdown source={p.description || p.shortDescription || ""} />
            </div>
          </section>
          {info.length > 0 && (
            <section>
              <h2 className="mb-3 text-xl font-bold">পণ্যের তথ্য</h2>
              <dl className="card divide-y divide-line text-[15px]">
                {info.map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[110px_1fr] gap-3 p-3">
                    <dt className="text-muted">{k}</dt>
                    <dd className="font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </div>

        <div className="mt-10">
          <Reviews productId={p.id} rating={p.rating} reviews={p.reviews} />
        </div>
      </div>

      {p.related.length > 0 && <Rail title="একই রকম আরও পণ্য" href={`/collections/${p.category.slug}`} items={p.related} />}
    </div>
  );
}
