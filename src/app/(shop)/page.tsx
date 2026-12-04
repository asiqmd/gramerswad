import Image from "next/image";
import Link from "next/link";
import { getFeaturedCategories, getHome, listProducts, type ProductCard } from "@/lib/catalog";
import { VillagePrice } from "@/components/shop/village-price";
import { LandingSpotlight } from "@/components/shop/landing-spotlight";
import { getHomeLandings } from "@/lib/landing";
import { getCachedSettings } from "@/lib/settings-cache";
import { HeroSlider } from "@/components/shop/hero-slider";
import { Rail } from "@/components/shop/rail";
import { bnDigits } from "@/lib/bn";

export default async function HomePage() {
  const [home, cats, s, popular, landings] = await Promise.all([
    getHome(),
    getFeaturedCategories(),
    getCachedSettings(),
    listProducts({ sort: "popular", perPage: 60 }),
    getHomeLandings(),
  ]);
  // the haat price board: the best seller of each category, so the board shows the whole range
  const board: ProductCard[] = [];
  const seen = new Set<string>();
  for (const p of popular?.items ?? []) {
    if (p.isCombo || seen.has(p.categoryName) || !p.variants.some((v) => v.available > 0)) continue;
    seen.add(p.categoryName);
    board.push(p);
    if (board.length === 6) break;
  }
  const side = home.heroSide[0];
  const site = process.env.SITE_URL || "http://localhost:3000";
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "OnlineStore",
    name: s.storeName,
    ...(s.companyName ? { legalName: s.companyName } : {}),
    ...(s.address ? { address: { "@type": "PostalAddress", streetAddress: s.address, addressCountry: "BD" } } : {}),
    url: site,
    logo: `${site}/brand/mark-full-square.svg`,
    ...(s.hotline ? { telephone: s.hotline } : {}),
    paymentAccepted: "Cash on delivery",
    areaServed: "BD",
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <section className="container-x pt-3 sm:pt-5">
        <div className="grid gap-3 lg:grid-cols-3">
          <div className="aspect-[16/9] lg:col-span-2 lg:aspect-auto lg:h-[400px]">
            <HeroSlider slides={home.heroMain} />
          </div>
          {side && (
            <Link href={side.link ?? "#"} className="group relative hidden overflow-hidden rounded-xl bg-green lg:block lg:h-[400px]">
              <Image src={side.image} alt="" fill sizes="33vw" className="object-cover transition duration-500 group-hover:scale-105" />
              <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/20 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6">
                <p className="text-2xl font-extrabold text-white">{side.title}</p>
                {side.subtitle && <p className="mt-1 text-cream/90">{side.subtitle}</p>}
                <span className="btn-orange mt-3 px-4 py-2 text-sm">দেখুন</span>
              </div>
            </Link>
          )}
        </div>
      </section>

      <LandingSpotlight items={landings} />

      {cats.length > 0 && (
        <section className="container-x mt-8 sm:mt-10" aria-labelledby="cats-title">
          <h2 id="cats-title" className="relative mb-3 pl-3 text-xl font-bold before:absolute before:top-1 before:bottom-1 before:left-0 before:w-1 before:rounded before:bg-orange sm:text-2xl">
            ক্যাটাগরি
          </h2>
          <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-5 sm:gap-4 lg:grid-cols-9">
            {cats.map((c) => (
              <li key={c.id}>
                <Link href={`/collections/${c.slug}`} className="group card flex flex-col items-center gap-2 p-2.5 text-center transition hover:border-green hover:shadow-pop sm:p-3">
                  <span className="relative block aspect-square w-full overflow-hidden rounded-lg bg-cream">
                    {c.image && <Image src={c.image} alt="" fill sizes="(min-width:1024px) 120px, 30vw" className="object-cover transition group-hover:scale-105" />}
                  </span>
                  <span className="text-[14px] leading-tight font-semibold group-hover:text-green sm:text-[15px]">{c.name}</span>
                  <span className="-mt-1 text-xs text-muted">{bnDigits(c._count.products)}টি পণ্য</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {home.sections.map((sec) => (
        <Rail key={sec.id} title={sec.title} href={sec.href} items={sec.products} />
      ))}

      {home.strips.map((b) => (
        <section key={b.id} className="container-x mt-10">
          <Link href={b.link ?? "#"} className="relative block h-36 overflow-hidden rounded-xl sm:h-48">
            <Image src={b.image} alt="" fill sizes="100vw" className="object-cover" />
            <div className="absolute inset-0 flex flex-col justify-center bg-gradient-to-r from-ink/70 to-transparent p-6">
              <p className="text-xl font-extrabold text-white sm:text-3xl">{b.title}</p>
              {b.subtitle && <p className="text-cream/90">{b.subtitle}</p>}
            </div>
          </Link>
        </section>
      ))}

      <section className="container-x mt-12">
        <div className="relative overflow-hidden rounded-2xl bg-cream">
          <div className="grid items-center gap-6 p-6 sm:p-10 md:grid-cols-2">
            <div>
              <p className="text-sm font-semibold text-orange-dark">আমাদের গল্প</p>
              <h2 className="mt-1 text-2xl font-extrabold text-green sm:text-3xl">নানাবাড়ির উঠানের সেই স্বাদ</h2>
              <p className="mt-3 text-[15px] leading-7 text-muted">
                খেজুর রসের ভোর, ঘানির ক্যাচক্যাচ শব্দ, নতুন ধানের গন্ধ — সেই খাঁটি জিনিসগুলো আমরা সরাসরি কৃষক আর কারিগরের কাছ থেকে আনি। প্রতিটি পণ্যের পাতায় লেখা থাকে কোথা থেকে এসেছে।
              </p>
              <Link href="/pages/about" className="btn-green mt-5">
                আমাদের কথা পড়ুন
              </Link>
            </div>
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl">
              <Image src="/img/village.jpg" alt="গ্রামের বাড়ির উঠান" fill sizes="(min-width:768px) 45vw, 100vw" className="object-cover" />
            </div>
          </div>
        </div>
      </section>

      {board.length >= 3 && <VillagePrice items={board} />}
    </>
  );
}
