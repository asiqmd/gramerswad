import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { CATALOG_TAG, getProduct } from "@/lib/catalog";
import { parseVideo, type Faq } from "@/lib/landing-shared";

export { parseVideo, type Faq, type Video } from "@/lib/landing-shared";

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x.trim()) : []);
const faqs = (v: unknown): Faq[] =>
  Array.isArray(v) ? v.filter((x): x is Faq => !!x && typeof x === "object" && typeof (x as Faq).q === "string" && typeof (x as Faq).a === "string") : [];

/** One active landing page with everything its public page needs (product, reviews). */
export const getLanding = unstable_cache(
  async (slug: string) => {
    const lp = await db.landingPage.findUnique({ where: { slug }, include: { product: { select: { slug: true } } } });
    if (!lp || !lp.isActive) return null;
    const product = await getProduct(lp.product.slug);
    if (!product) return null;
    return {
      id: lp.id,
      slug: lp.slug,
      title: lp.title,
      subtitle: lp.subtitle,
      badge: lp.badge,
      heroImage: lp.heroImage ?? product.images[0]?.url ?? null,
      video: parseVideo(lp.videoUrl),
      ctaText: lp.ctaText || "এখনই অর্ডার করুন",
      benefits: strings(lp.benefits),
      body: lp.body,
      gallery: strings(lp.gallery),
      faqs: faqs(lp.faqs),
      showReviews: lp.showReviews,
      offerEndsAt: lp.offerEndsAt?.toISOString() ?? null,
      seoTitle: lp.seoTitle,
      seoDescription: lp.seoDescription,
      product,
    };
  },
  ["landing"],
  { tags: [CATALOG_TAG], revalidate: 300 },
);

export type LandingDetail = NonNullable<Awaited<ReturnType<typeof getLanding>>>;

export type LandingCard = {
  slug: string;
  title: string;
  subtitle: string | null;
  badge: string | null;
  image: string | null;
  ctaText: string;
  productName: string;
  price: number;
  compareAtPrice: number | null;
  label: string;
};

/** Active landing pages marked for the home page, in their set order. */
export const getHomeLandings = unstable_cache(
  async (): Promise<LandingCard[]> => {
    const rows = await db.landingPage.findMany({
      where: { isActive: true, showOnHome: true, product: { isActive: true } },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      take: 12,
      include: {
        product: {
          select: {
            name: true,
            images: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } },
            variants: { where: { isActive: true }, orderBy: { sortOrder: "asc" }, select: { label: true, price: true, compareAtPrice: true } },
          },
        },
      },
    });
    return rows
      .filter((r) => r.product.variants.length)
      .map((r) => {
        const v = r.product.variants.reduce((a, b) => (b.price < a.price ? b : a));
        return {
          slug: r.slug,
          title: r.title,
          subtitle: r.subtitle,
          badge: r.badge,
          image: r.heroImage ?? r.product.images[0]?.url ?? null,
          ctaText: r.ctaText,
          productName: r.product.name,
          price: v.price,
          compareAtPrice: v.compareAtPrice,
          label: v.label,
        };
      });
  },
  ["home-landings"],
  { tags: [CATALOG_TAG], revalidate: 300 },
);
