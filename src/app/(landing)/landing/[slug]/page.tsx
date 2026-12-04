import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Banknote, BadgeCheck, CircleCheck, HandCoins, PackageCheck, RotateCcw, Truck } from "lucide-react";
import { getLanding } from "@/lib/landing";
import { getLiveStock, getPlaces, getZones } from "@/lib/catalog";
import { getCachedSettings } from "@/lib/settings-cache";
import { getSavedDelivery } from "@/lib/saved-delivery";
import { Markdown } from "@/components/markdown";
import { Reviews, Stars } from "@/components/shop/reviews";
import { ViewContentTracker } from "@/components/shop/trackers";
import { savePercent, taka } from "@/lib/money";
import { bnDigits } from "@/lib/bn";
import { LandingOrder } from "./landing-order";
import { Countdown, MobileOrderBar, StickyAside } from "./landing-client";

export async function generateMetadata({ params }: PageProps<"/landing/[slug]">): Promise<Metadata> {
  const lp = await getLanding((await params).slug);
  if (!lp) return { title: "পাওয়া যায়নি" };
  const title = lp.seoTitle || lp.title;
  const description = lp.seoDescription || lp.subtitle || lp.product.shortDescription || `${lp.product.name} — সারা দেশে ক্যাশ অন ডেলিভারি।`;
  return {
    title: { absolute: `${title} | গ্রামের স্বাদ` },
    description,
    alternates: { canonical: `/landing/${lp.slug}` },
    openGraph: { title, description, images: lp.heroImage ? [lp.heroImage] : undefined },
  };
}

export default async function LandingPage({ params }: PageProps<"/landing/[slug]">) {
  const lp = await getLanding((await params).slug);
  if (!lp) notFound();
  const p = lp.product;
  const [stock, places, s, zones, saved] = await Promise.all([getLiveStock(p.id), getPlaces(), getCachedSettings(), getZones(), getSavedDelivery()]);

  const variants = p.variants.map((v) => ({ id: v.id, label: v.label, price: v.price, compareAtPrice: v.compareAtPrice, available: stock[v.id] ?? 0 }));
  const inStock = variants.filter((v) => v.available > 0);
  const lead = inStock.reduce<(typeof variants)[number] | null>((a, b) => (!a || b.price < a.price ? b : a), null) ?? variants[0];
  const save = savePercent(lead.price, lead.compareAtPrice);
  const totalLeft = inStock.reduce((n, v) => n + v.available, 0);
  // eslint-disable-next-line react-hooks/purity -- server component, rendered per request
  const offerLive = lp.offerEndsAt && new Date(lp.offerEndsAt).getTime() > Date.now();
  const cheapestFee = zones.length ? Math.min(...zones.map((z) => z.baseFee)) : null;

  const trust = [
    { icon: Banknote, title: "ক্যাশ অন ডেলিভারি", text: "পণ্য হাতে পেয়ে টাকা দিন" },
    { icon: PackageCheck, title: "দেখে নিন", text: "খুলে দেখে তারপর রাখুন" },
    { icon: RotateCcw, title: "সহজ রিটার্ন", text: "সমস্যা হলে সঙ্গে সঙ্গে ফেরত" },
    { icon: Truck, title: "সারা দেশে", text: "৬৪ জেলায় হোম ডেলিভারি" },
  ];

  const cta = (
    <a href="#order" className="btn-orange w-full py-3.5 text-lg shadow-lg shadow-orange/25 sm:w-auto sm:px-10">
      {lp.ctaText}
    </a>
  );

  return (
    <div className="bg-paper pb-10">
      <ViewContentTracker id={lead.id} name={p.name} price={lead.price} label={lead.label} />
      <div className="container-x grid gap-6 pt-4 sm:pt-8 lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-10">
        {/* ── hero ── */}
        <section className="min-w-0 lg:col-start-1 lg:row-start-1" aria-labelledby="lp-title">
          {lp.badge && <p className="mb-2 inline-block rounded-full bg-orange px-3 py-1 text-sm font-bold text-white">{lp.badge}</p>}
          <h1 id="lp-title" className="text-[28px] leading-[1.2] font-extrabold text-green-dark sm:text-[40px]">
            {lp.title}
          </h1>
          {lp.subtitle && <p className="mt-3 text-[17px] leading-8 text-ink/80">{lp.subtitle}</p>}
          {p.rating.count > 0 && (
            <a href="#reviews" className="mt-2 inline-flex items-center gap-2 text-sm text-muted hover:text-green">
              <Stars value={p.rating.avg} /> {bnDigits(p.rating.avg.toFixed(1))} · {bnDigits(p.rating.count)} জন ক্রেতার রিভিউ
            </a>
          )}

          {lp.heroImage && (
            <div className="relative mt-5 aspect-square overflow-hidden rounded-2xl bg-cream sm:aspect-[4/3]">
              <Image src={lp.heroImage} alt={p.name} fill priority sizes="(min-width: 1024px) 60vw, 100vw" className="object-cover" />
              {save > 0 && <span className="absolute top-3 left-3 rounded-full bg-orange px-3 py-1.5 text-sm font-bold text-white shadow">{bnDigits(save)}% ছাড়</span>}
            </div>
          )}

          <div className="mt-5 rounded-2xl border border-line bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
              <span className="text-3xl font-extrabold text-orange-dark sm:text-4xl">{taka(lead.price)}</span>
              {lead.compareAtPrice && lead.compareAtPrice > lead.price && <span className="pb-1 text-lg text-muted line-through">{taka(lead.compareAtPrice)}</span>}
              <span className="pb-1 text-sm text-muted">/ {lead.label}</span>
            </div>
            {lead.compareAtPrice && lead.compareAtPrice > lead.price && <p className="mt-1 font-semibold text-green">আপনি বাঁচাচ্ছেন {taka(lead.compareAtPrice - lead.price)}</p>}
            <p className="mt-2 flex items-center gap-2 text-sm text-green">
              <HandCoins className="size-4 shrink-0" aria-hidden /> গ্রামের দামে — দালাল ছাড়া, সরাসরি গ্রাম থেকে
            </p>
            {offerLive && lp.offerEndsAt && <Countdown endsAt={lp.offerEndsAt} />}
            {totalLeft > 0 && totalLeft <= 15 && <p className="mt-3 rounded-lg bg-orange/10 px-3 py-2 text-sm font-semibold text-orange-dark">স্টকে আর মাত্র {bnDigits(totalLeft)}টি আছে</p>}
            <div className="mt-4 hidden lg:block">{cta}</div>
          </div>
        </section>

        {/* ── order form: right after the hero on phones, sticky beside the content on desktop ── */}
        <div className="lg:col-start-2 lg:row-span-3 lg:row-start-1">
          <StickyAside>
            <LandingOrder
              landingPageId={lp.id}
              product={{ id: p.id, name: p.name, image: p.images[0]?.url ?? lp.heroImage }}
              variants={variants}
              defaultVariantId={lead.available > 0 ? lead.id : null}
              places={places}
              saved={saved}
              hotline={s.hotline}
              ctaText={lp.ctaText}
            />
          </StickyAside>
        </div>

        {/* ── the rest of the story ── */}
        <div className="min-w-0 space-y-8 lg:col-start-1 lg:row-start-2">
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {trust.map((t) => (
              <li key={t.title} className="rounded-xl border border-line bg-white p-3 text-center">
                <t.icon className="mx-auto size-6 text-green" aria-hidden />
                <p className="mt-1.5 text-sm font-bold">{t.title}</p>
                <p className="text-xs text-muted">{t.text}</p>
              </li>
            ))}
          </ul>

          {lp.video && (
            <section aria-label="ভিডিও">
              <div className="aspect-video overflow-hidden rounded-2xl bg-ink">
                {lp.video.kind === "youtube" ? (
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${lp.video.id}?rel=0&modestbranding=1`}
                    title={`${p.name} — ভিডিও`}
                    loading="lazy"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="size-full"
                  />
                ) : lp.video.kind === "facebook" ? (
                  <iframe
                    src={`https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(lp.video.href)}&show_text=false`}
                    title={`${p.name} — ভিডিও`}
                    loading="lazy"
                    allow="autoplay; clipboard-write; encrypted-media; picture-in-picture"
                    allowFullScreen
                    className="size-full"
                  />
                ) : (
                  <video src={lp.video.src} controls preload="metadata" playsInline className="size-full" />
                )}
              </div>
            </section>
          )}

          {lp.benefits.length > 0 && (
            <section className="rounded-2xl bg-green-dark p-5 text-cream sm:p-7" aria-labelledby="why-title">
              <h2 id="why-title" className="text-2xl font-extrabold text-white">
                কেন আমাদের {p.name}?
              </h2>
              <ul className="mt-4 space-y-3">
                {lp.benefits.map((b) => (
                  <li key={b} className="flex gap-3 text-[17px] leading-7">
                    <CircleCheck className="mt-1 size-5 shrink-0 text-leaf-light" aria-hidden />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-6 lg:hidden">{cta}</div>
            </section>
          )}

          {lp.body && (
            <section className="rounded-2xl border border-line bg-white p-5 sm:p-7">
              <Markdown source={lp.body} />
            </section>
          )}

          {lp.gallery.length > 0 && (
            <section aria-label="আরও ছবি">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {lp.gallery.map((src, i) => (
                  <div key={src} className="relative aspect-square overflow-hidden rounded-xl bg-cream">
                    <Image src={src} alt={`${p.name} — ছবি ${bnDigits(i + 1)}`} fill sizes="(min-width: 1024px) 20vw, 50vw" className="object-cover" />
                  </div>
                ))}
              </div>
            </section>
          )}

          {lp.showReviews && p.rating.count > 0 && <Reviews productId={p.id} rating={p.rating} reviews={p.reviews} />}

          {lp.faqs.length > 0 && (
            <section aria-labelledby="faq-title">
              <h2 id="faq-title" className="mb-3 text-xl font-bold">
                সাধারণ জিজ্ঞাসা
              </h2>
              <div className="divide-y divide-line rounded-2xl border border-line bg-white">
                {lp.faqs.map((f, i) => (
                  <details key={i} className="group p-4" open={i === 0}>
                    <summary className="flex cursor-pointer list-none items-start justify-between gap-3 font-semibold">
                      {f.q}
                      <span className="mt-0.5 text-xl leading-none text-green transition group-open:rotate-45" aria-hidden>
                        +
                      </span>
                    </summary>
                    <p className="mt-2 leading-7 whitespace-pre-line text-ink/80">{f.a}</p>
                  </details>
                ))}
              </div>
            </section>
          )}

          <section className="rounded-2xl border-2 border-orange bg-white p-5 text-center sm:p-7">
            <p className="text-sm font-semibold text-orange-dark">গ্রামের স্বাদ, গ্রামের দামে</p>
            <h2 className="mt-1 text-2xl font-extrabold">{p.name}</h2>
            <p className="mt-1 text-lg">
              মাত্র <span className="font-extrabold text-orange-dark">{taka(lead.price)}</span>
              {cheapestFee != null && cheapestFee > 0 && <span className="text-sm text-muted"> + ডেলিভারি {taka(cheapestFee)} থেকে</span>}
            </p>
            <p className="mt-1 text-sm text-muted">আগে কোনো টাকা লাগবে না — পণ্য হাতে পেয়ে দাম দিন।</p>
            <div className="mt-4">{cta}</div>
            {s.hotline && (
              <p className="mt-3 text-sm text-muted">
                অথবা ফোন করুন{" "}
                <a href={`tel:${s.hotline}`} className="font-semibold text-green underline">
                  {bnDigits(s.hotline)}
                </a>
              </p>
            )}
          </section>

          {p.origin && (
            <p className="flex items-center gap-2 text-sm text-muted">
              <BadgeCheck className="size-4 text-green" aria-hidden /> উৎস: {p.origin}
              {p.bstiNumber ? ` · বিএসটিআই: ${p.bstiNumber}` : ""}
            </p>
          )}
        </div>
      </div>

      <MobileOrderBar price={lead.price} ctaText={lp.ctaText} disabled={inStock.length === 0} />
    </div>
  );
}
