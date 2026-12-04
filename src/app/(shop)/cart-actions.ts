"use server";

import { db } from "@/lib/db";
import { availableQty } from "@/lib/inventory";

export type LiveLine = {
  variantId: number;
  productId: number;
  slug: string;
  name: string;
  label: string;
  price: number;
  compareAtPrice: number | null;
  image: string | null;
  available: number;
};

export type Suggestion = { productId: number; slug: string; name: string; image: string | null; variant: { id: number; label: string; price: number; compareAtPrice: number | null; available: number } };

/** Current price, name and stock for the variants in a browser cart, plus a few suggestions. */
export async function refreshCart(variantIds: number[]): Promise<{ lines: LiveLine[]; suggestions: Suggestion[] }> {
  const ids = [...new Set(variantIds.filter((n) => Number.isInteger(n) && n > 0))].slice(0, 60);
  const variants = ids.length
    ? await db.variant.findMany({
        where: { id: { in: ids }, isActive: true, product: { isActive: true } },
        include: {
          product: { include: { images: { orderBy: { sortOrder: "asc" }, take: 1 } } },
          comboItems: { include: { componentVariant: { select: { stockOnHand: true, stockReserved: true } } } },
        },
      })
    : [];
  const lines = variants.map((v) => ({
    variantId: v.id,
    productId: v.productId,
    slug: v.product.slug,
    name: v.product.name,
    label: v.label,
    price: v.price,
    compareAtPrice: v.compareAtPrice,
    image: v.product.images[0]?.url ?? null,
    available: availableQty(v, v.comboItems),
  }));

  const inCart = new Set(lines.map((l) => l.productId));
  const popular = await db.product.findMany({
    where: { isActive: true, id: { notIn: [...inCart] }, variants: { some: { isActive: true } } },
    orderBy: [{ isBestSeller: "desc" }, { soldCount: "desc" }],
    take: 8,
    include: {
      images: { orderBy: { sortOrder: "asc" }, take: 1 },
      variants: {
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
        include: { comboItems: { include: { componentVariant: { select: { stockOnHand: true, stockReserved: true } } } } },
      },
    },
  });
  const suggestions: Suggestion[] = [];
  for (const p of popular) {
    const v = p.variants.map((x) => ({ x, a: availableQty(x, x.comboItems) })).find((y) => y.a > 0);
    if (!v) continue;
    suggestions.push({
      productId: p.id,
      slug: p.slug,
      name: p.name,
      image: p.images[0]?.url ?? null,
      variant: { id: v.x.id, label: v.x.label, price: v.x.price, compareAtPrice: v.x.compareAtPrice, available: v.a },
    });
    if (suggestions.length >= 6) break;
  }
  return { lines, suggestions };
}
