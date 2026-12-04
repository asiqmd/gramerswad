"use server";

import { listProducts } from "@/lib/catalog";

export async function searchSuggest(q: string) {
  const term = q.trim().slice(0, 60);
  if (term.length < 2) return [];
  const r = await listProducts({ q: term, perPage: 6 });
  return (r?.items ?? []).slice(0, 6).map((p) => ({ slug: p.slug, name: p.name, image: p.image, price: p.minPrice }));
}
