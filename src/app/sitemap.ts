import type { MetadataRoute } from "next";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = process.env.SITE_URL || "http://localhost:3000";
  const [products, categories, pages, landings] = await Promise.all([
    db.product.findMany({ where: { isActive: true }, select: { slug: true, updatedAt: true } }),
    db.category.findMany({ where: { isActive: true }, select: { slug: true, updatedAt: true } }),
    db.page.findMany({ where: { isPublished: true }, select: { slug: true, updatedAt: true } }),
    db.landingPage.findMany({ where: { isActive: true, product: { isActive: true } }, select: { slug: true, updatedAt: true } }),
  ]);
  return [
    { url: `${site}/`, changeFrequency: "daily", priority: 1 },
    { url: `${site}/collections/all`, changeFrequency: "daily", priority: 0.8 },
    { url: `${site}/offers`, changeFrequency: "daily", priority: 0.7 },
    ...categories.map((c) => ({ url: `${site}/collections/${c.slug}`, lastModified: c.updatedAt, priority: 0.8 })),
    ...products.map((p) => ({ url: `${site}/products/${p.slug}`, lastModified: p.updatedAt, priority: 0.9 })),
    ...landings.map((l) => ({ url: `${site}/landing/${l.slug}`, lastModified: l.updatedAt, priority: 0.8 })),
    ...pages.map((p) => ({ url: `${site}/pages/${p.slug}`, lastModified: p.updatedAt, priority: 0.3 })),
  ];
}
