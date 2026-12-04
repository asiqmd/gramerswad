import type { Prisma } from "@/generated/prisma/client";

export type InvParams = { q: string; filter: string; category: string };

export function inventoryWhere(p: InvParams): Prisma.VariantWhereInput {
  return {
    comboItems: { none: {} },
    ...(p.filter === "inactive" ? { OR: [{ isActive: false }, { product: { isActive: false } }] } : { isActive: true, product: { isActive: true } }),
    ...(p.category ? { product: { categoryId: Number(p.category), ...(p.filter === "inactive" ? {} : { isActive: true }) } } : {}),
    ...(p.q
      ? {
          AND: [
            {
              OR: [
                { sku: { contains: p.q, mode: "insensitive" } },
                { label: { contains: p.q, mode: "insensitive" } },
                { product: { name: { contains: p.q, mode: "insensitive" } } },
                { product: { nameEn: { contains: p.q, mode: "insensitive" } } },
              ],
            },
          ],
        }
      : {}),
  };
}
