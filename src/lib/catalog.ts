/**
 * Storefront reads. Cached with unstable_cache under the "catalog" tag; the admin revalidates
 * that tag on every catalogue change. Stock shown on cards may be up to a minute old; the product
 * page reads live stock, and checkout always re-checks under a row lock.
 */
import { unstable_cache } from "next/cache";
import { db } from "./db";
import { availableQty } from "./inventory";
import type { Prisma } from "@/generated/prisma/client";

export const CATALOG_TAG = "catalog";

const variantInclude = {
  where: { isActive: true },
  orderBy: { sortOrder: "asc" },
  include: { comboItems: { include: { componentVariant: { select: { stockOnHand: true, stockReserved: true } } } } },
} satisfies Prisma.Product$variantsArgs;

const cardInclude = {
  images: { orderBy: { sortOrder: "asc" }, take: 2 },
  variants: variantInclude,
  category: { select: { name: true, slug: true } },
} satisfies Prisma.ProductInclude;

type CardRow = Prisma.ProductGetPayload<{ include: typeof cardInclude }>;

export type CardVariant = { id: number; label: string; price: number; compareAtPrice: number | null; available: number };
export type ProductCard = {
  id: number;
  slug: string;
  name: string;
  image: string | null;
  image2: string | null;
  isNew: boolean;
  isBestSeller: boolean;
  freeDelivery: boolean;
  isCombo: boolean;
  categoryName: string;
  variants: CardVariant[];
  minPrice: number;
  soldCount: number;
  createdAt: number;
};

function toCard(p: CardRow): ProductCard {
  const variants = p.variants.map((v) => ({
    id: v.id,
    label: v.label,
    price: v.price,
    compareAtPrice: v.compareAtPrice,
    available: availableQty(v, v.comboItems),
  }));
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    image: p.images[0]?.url ?? null,
    image2: p.images[1]?.url ?? null,
    isNew: p.isNew,
    isBestSeller: p.isBestSeller,
    freeDelivery: p.freeDelivery,
    isCombo: p.isCombo,
    categoryName: p.category.name,
    variants,
    minPrice: variants.length ? Math.min(...variants.map((v) => v.price)) : 0,
    soldCount: p.soldCount,
    createdAt: p.createdAt.getTime(),
  };
}

const sellable = { isActive: true, variants: { some: { isActive: true } } } satisfies Prisma.ProductWhereInput;

// ───────────────────────────── navigation ─────────────────────────────

export type NavCategory = { id: number; name: string; slug: string; image: string | null; children: { id: number; name: string; slug: string }[] };

export const getNavCategories = unstable_cache(
  async (): Promise<NavCategory[]> => {
    const rows = await db.category.findMany({
      where: { isActive: true, parentId: null },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      include: { children: { where: { isActive: true }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true, slug: true } } },
    });
    return rows.filter((c) => c.showInNav).map((c) => ({ id: c.id, name: c.name, slug: c.slug, image: c.image, children: c.children }));
  },
  ["nav-categories"],
  { tags: [CATALOG_TAG], revalidate: 600 },
);

export const getFeaturedCategories = unstable_cache(
  async () =>
    db.category.findMany({
      where: { isActive: true, isFeatured: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: { id: true, name: true, slug: true, image: true, _count: { select: { products: { where: sellable } } } },
    }),
  ["featured-categories"],
  { tags: [CATALOG_TAG], revalidate: 600 },
);

// ───────────────────────────── home ─────────────────────────────

export type HomeSectionData = { id: number; title: string; type: string; href: string; products: ProductCard[] };

export const getHome = unstable_cache(
  async () => {
    const [banners, sections] = await Promise.all([
      db.banner.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
      db.homeSection.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, include: { category: true } }),
    ]);
    const out: HomeSectionData[] = [];
    for (const s of sections) {
      let where: Prisma.ProductWhereInput = sellable;
      let orderBy: Prisma.ProductOrderByWithRelationInput[] = [{ sortOrder: "asc" }];
      let href = "/collections/all";
      if (s.type === "CATEGORY" && s.category) {
        where = { ...sellable, category: { OR: [{ id: s.category.id }, { parentId: s.category.id }] } };
        href = `/collections/${s.category.slug}`;
      } else if (s.type === "BEST_SELLING") {
        orderBy = [{ isBestSeller: "desc" }, { soldCount: "desc" }, { sortOrder: "asc" }];
        href = "/collections/all?sort=popular";
      } else if (s.type === "NEW") {
        where = { ...sellable, isNew: true };
        orderBy = [{ createdAt: "desc" }];
        href = "/collections/all?sort=new";
      } else if (s.type === "COMBOS") {
        where = { ...sellable, isCombo: true };
        href = "/collections/combo";
      } else if (s.type === "OFFERS") {
        where = { ...sellable, variants: { some: { isActive: true, compareAtPrice: { not: null } } } };
        href = "/offers";
      } else if (s.type === "FEATURED") {
        where = { ...sellable, isFeatured: true };
      }
      const rows = await db.product.findMany({ where, orderBy, take: s.limit, include: cardInclude });
      if (rows.length) out.push({ id: s.id, title: s.title, type: s.type, href, products: rows.map(toCard) });
    }
    return {
      heroMain: banners.filter((b) => b.position === "HERO_MAIN").map(({ createdAt: _c, ...b }) => b),
      heroSide: banners.filter((b) => b.position === "HERO_SIDE").map(({ createdAt: _c, ...b }) => b),
      strips: banners.filter((b) => b.position === "STRIP").map(({ createdAt: _c, ...b }) => b),
      sections: out,
    };
  },
  ["home"],
  { tags: [CATALOG_TAG], revalidate: 60 },
);

// ───────────────────────────── listing & search ─────────────────────────────

import { type SortKey } from "./catalog-shared";
export { SORTS, type SortKey } from "./catalog-shared";

const allCards = unstable_cache(
  async (): Promise<ProductCard[]> => {
    const rows = await db.product.findMany({
      where: sellable,
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      include: cardInclude,
      take: 2000,
    });
    return rows.map(toCard);
  },
  ["all-cards"],
  { tags: [CATALOG_TAG], revalidate: 60 },
);

const categoryIndex = unstable_cache(
  async () => {
    const cats = await db.category.findMany({ where: { isActive: true }, select: { id: true, slug: true, name: true, parentId: true, description: true, image: true } });
    const products = await db.product.findMany({ where: sellable, select: { id: true, categoryId: true, nameEn: true, shortDescription: true } });
    return { cats, products };
  },
  ["category-index"],
  { tags: [CATALOG_TAG], revalidate: 60 },
);

export async function getCategory(slug: string) {
  const { cats } = await categoryIndex();
  const cat = cats.find((c) => c.slug === slug);
  if (!cat) return null;
  const children = cats.filter((c) => c.parentId === cat.id);
  const parent = cat.parentId ? cats.find((c) => c.id === cat.parentId) ?? null : null;
  return { ...cat, children, parent };
}

function sortCards(items: ProductCard[], sort: SortKey) {
  const list = [...items];
  if (sort === "price-asc") list.sort((a, b) => a.minPrice - b.minPrice);
  else if (sort === "price-desc") list.sort((a, b) => b.minPrice - a.minPrice);
  else if (sort === "new") list.sort((a, b) => b.createdAt - a.createdAt);
  else list.sort((a, b) => Number(b.isBestSeller) - Number(a.isBestSeller) || b.soldCount - a.soldCount);
  // in-stock first, keep order otherwise
  return list.sort((a, b) => Number(b.variants.some((v) => v.available > 0)) - Number(a.variants.some((v) => v.available > 0)));
}

export type ListQuery = {
  category?: string | null; // slug or "all"
  q?: string | null;
  sort?: SortKey;
  min?: number | null; // paisa
  max?: number | null;
  offers?: boolean;
  inStock?: boolean;
  page?: number;
  perPage?: number;
};

const normalize = (s: string) => s.toLowerCase().normalize("NFC").replace(/\s+/g, " ").trim();

export async function listProducts(q: ListQuery) {
  const [cards, idx] = await Promise.all([allCards(), categoryIndex()]);
  let items = cards;
  if (q.category && q.category !== "all") {
    const cat = idx.cats.find((c) => c.slug === q.category);
    if (!cat) return null;
    const ids = new Set([cat.id, ...idx.cats.filter((c) => c.parentId === cat.id).map((c) => c.id)]);
    const productIds = new Set(idx.products.filter((p) => ids.has(p.categoryId)).map((p) => p.id));
    items = items.filter((p) => productIds.has(p.id));
  }
  if (q.q) {
    const terms = normalize(q.q).split(" ").filter(Boolean);
    const extra = new Map(idx.products.map((p) => [p.id, `${p.nameEn ?? ""} ${p.shortDescription ?? ""}`]));
    items = items.filter((p) => {
      // the slug is Banglish ("khejurer-patali-gur"), so "modhu" or "gur" typed in English letters also finds it
      const hay = normalize(`${p.name} ${p.slug.replace(/-/g, " ")} ${p.categoryName} ${extra.get(p.id) ?? ""}`);
      return terms.every((t) => hay.includes(t));
    });
  }
  if (q.offers) items = items.filter((p) => p.variants.some((v) => v.compareAtPrice && v.compareAtPrice > v.price));
  if (q.inStock) items = items.filter((p) => p.variants.some((v) => v.available > 0));
  const prices = items.map((p) => p.minPrice);
  const priceRange = prices.length ? { min: Math.min(...prices), max: Math.max(...prices) } : { min: 0, max: 0 };
  if (q.min != null) items = items.filter((p) => p.minPrice >= q.min!);
  if (q.max != null) items = items.filter((p) => p.minPrice <= q.max!);
  items = sortCards(items, q.sort ?? "popular");
  const perPage = q.perPage ?? 24;
  const page = Math.max(1, q.page ?? 1);
  return { total: items.length, items: items.slice(0, page * perPage), hasMore: items.length > page * perPage, page, priceRange };
}

// ───────────────────────────── product page ─────────────────────────────

export const getProduct = unstable_cache(
  async (slug: string) => {
    const p = await db.product.findUnique({
      where: { slug },
      include: {
        images: { orderBy: { sortOrder: "asc" } },
        variants: {
          where: { isActive: true },
          orderBy: { sortOrder: "asc" },
          include: { comboItems: { include: { componentVariant: { include: { product: { select: { name: true, slug: true } } } } } } },
        },
        category: { include: { parent: true } },
        brand: true,
      },
    });
    if (!p || !p.isActive || !p.variants.length) return null;
    const [ratings, reviews] = await Promise.all([
      db.review.groupBy({ by: ["rating"], where: { productId: p.id, status: "APPROVED" }, _count: true }),
      db.review.findMany({
        where: { productId: p.id, status: "APPROVED" },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: { id: true, name: true, rating: true, comment: true, isVerified: true, createdAt: true },
      }),
    ]);
    const count = ratings.reduce((n, r) => n + r._count, 0);
    const avg = count ? ratings.reduce((s, r) => s + r.rating * r._count, 0) / count : 0;
    const related = await db.product.findMany({
      where: { ...sellable, categoryId: p.categoryId, id: { not: p.id } },
      orderBy: [{ isBestSeller: "desc" }, { soldCount: "desc" }],
      take: 10,
      include: cardInclude,
    });
    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      nameEn: p.nameEn,
      shortDescription: p.shortDescription,
      description: p.description,
      isCombo: p.isCombo,
      isNew: p.isNew,
      isBestSeller: p.isBestSeller,
      freeDelivery: p.freeDelivery,
      origin: p.origin,
      ingredients: p.ingredients,
      shelfLife: p.shelfLife,
      storage: p.storage,
      bstiNumber: p.bstiNumber,
      seoTitle: p.seoTitle,
      seoDescription: p.seoDescription,
      brand: p.brand ? { name: p.brand.name, slug: p.brand.slug } : null,
      category: { name: p.category.name, slug: p.category.slug, parent: p.category.parent ? { name: p.category.parent.name, slug: p.category.parent.slug } : null },
      images: p.images.map((i) => ({ url: i.url, alt: i.alt ?? p.name })),
      variants: p.variants.map((v) => ({
        id: v.id,
        label: v.label,
        sku: v.sku,
        price: v.price,
        compareAtPrice: v.compareAtPrice,
        weightGrams: v.weightGrams,
        components: v.comboItems.map((c) => ({
          quantity: c.quantity,
          label: c.componentVariant.label,
          name: c.componentVariant.product.name,
          slug: c.componentVariant.product.slug,
        })),
      })),
      rating: { avg, count, breakdown: [5, 4, 3, 2, 1].map((r) => ({ rating: r, count: ratings.find((x) => x.rating === r)?._count ?? 0 })) },
      reviews: reviews.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
      related: related.map(toCard),
    };
  },
  ["product"],
  { tags: [CATALOG_TAG], revalidate: 300 },
);

export type ProductDetail = NonNullable<Awaited<ReturnType<typeof getProduct>>>;

/** Live availability for one product's variants (not cached). */
export async function getLiveStock(productId: number) {
  const variants = await db.variant.findMany({ where: { productId, isActive: true }, include: variantInclude.include });
  return Object.fromEntries(variants.map((v) => [v.id, availableQty(v, v.comboItems)])) as Record<number, number>;
}

// ───────────────────────────── pages & places ─────────────────────────────

export const getFooterPages = unstable_cache(
  async () =>
    db.page.findMany({ where: { isPublished: true, showInFooter: true }, orderBy: { sortOrder: "asc" }, select: { slug: true, title: true } }),
  ["footer-pages"],
  { tags: [CATALOG_TAG], revalidate: 600 },
);

export const getPage = unstable_cache(
  async (slug: string) => {
    const p = await db.page.findUnique({ where: { slug } });
    if (!p || !p.isPublished) return null;
    return { slug: p.slug, title: p.title, content: p.content, updatedAt: p.updatedAt.toISOString() };
  },
  ["page"],
  { tags: [CATALOG_TAG], revalidate: 600 },
);

export type Place = { id: number; name: string; bnName: string; zone: { id: number; name: string; etaText: string }; thanas: { id: number; name: string; bnName: string }[] };

export const getPlaces = unstable_cache(
  async (): Promise<Place[]> => {
    const rows = await db.district.findMany({
      include: { zone: true, thanas: { orderBy: { bnName: "asc" }, select: { id: true, name: true, bnName: true } } },
    });
    // Dhaka first, then alphabetical by Bangla name
    return rows
      .map((d) => ({ id: d.id, name: d.name, bnName: d.bnName, zone: { id: d.zone.id, name: d.zone.name, etaText: d.zone.etaText }, thanas: d.thanas }))
      .sort((a, b) => (a.name === "Dhaka" ? -1 : b.name === "Dhaka" ? 1 : a.bnName.localeCompare(b.bnName, "bn")));
  },
  ["places"],
  { tags: [CATALOG_TAG, "places"], revalidate: 3600 },
);

export const getZones = unstable_cache(
  async () =>
    db.deliveryZone.findMany({
      orderBy: { sortOrder: "asc" },
      select: { id: true, code: true, name: true, baseFee: true, baseWeightGrams: true, extraPerKg: true, etaText: true },
    }),
  ["zones"],
  { tags: [CATALOG_TAG, "places"], revalidate: 3600 },
);
