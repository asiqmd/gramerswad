"use server";

import { z } from "zod";
import { revalidateTag } from "next/cache";
import { requireStaff } from "@/lib/session";
import { db } from "@/lib/db";
import { run, slugify, UserError, type ActionResult } from "@/lib/admin/action";
import { adjustStock } from "@/lib/inventory";
import { audit } from "@/lib/audit";
import { CATALOG_TAG } from "@/lib/catalog";
import { deleteImage } from "@/lib/media";

const VariantSchema = z.object({
  id: z.number().int().positive().nullable(),
  label: z.string().trim().min(1, "Label is required").max(40),
  sku: z
    .string()
    .trim()
    .min(2, "SKU is required")
    .max(40)
    .regex(/^[A-Za-z0-9._-]+$/, "Letters, numbers, - and _ only")
    .transform((s) => s.toUpperCase()),
  price: z.number().int().min(100, "Price must be at least ৳1"),
  compareAtPrice: z.number().int().positive().nullable(),
  weightGrams: z.number().int().min(1).max(100000),
  lowStockThreshold: z.number().int().min(0).max(100000),
  isActive: z.boolean(),
  openingStock: z.number().int().min(0).max(100000).nullable(),
});

const ProductSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(120),
  nameEn: z.string().trim().max(120).nullable(),
  slug: z
    .string()
    .trim()
    .max(90)
    .regex(/^[a-z0-9-]*$/, "Use lowercase letters, numbers and dashes"),
  categoryId: z.number().int().positive("Pick a category"),
  brandId: z.number().int().positive().nullable(),
  shortDescription: z.string().trim().max(300).nullable(),
  description: z.string().max(20000),
  isActive: z.boolean(),
  isFeatured: z.boolean(),
  isBestSeller: z.boolean(),
  isNew: z.boolean(),
  freeDelivery: z.boolean(),
  isCombo: z.boolean(),
  origin: z.string().trim().max(200).nullable(),
  ingredients: z.string().trim().max(500).nullable(),
  shelfLife: z.string().trim().max(200).nullable(),
  storage: z.string().trim().max(200).nullable(),
  bstiNumber: z.string().trim().max(60).nullable(),
  seoTitle: z.string().trim().max(70).nullable(),
  seoDescription: z.string().trim().max(170).nullable(),
  sortOrder: z.number().int(),
  images: z.array(z.object({ url: z.string().regex(/^\/(media|img|brand)\//), alt: z.string().max(160).nullable() })).max(12),
  variants: z.array(VariantSchema).min(1, "Add at least one size / variant"),
  combo: z.array(z.object({ variantId: z.number().int().positive(), quantity: z.number().int().min(1).max(50) })),
});
export type ProductPayload = z.input<typeof ProductSchema>;

function fieldErrors(e: z.ZodError) {
  const fe: Record<string, string> = {};
  for (const i of e.issues) {
    const key = i.path.map(String).join(".");
    fe[key] ??= i.message;
  }
  return fe;
}

const bump = () => revalidateTag(CATALOG_TAG, { expire: 0 });

export async function saveProductAction(id: number | null, raw: ProductPayload): Promise<ActionResult<{ id: number }>> {
  return run(async () => {
    const staff = await requireStaff(["OWNER", "MANAGER"]);
    const parsed = ProductSchema.safeParse(raw);
    if (!parsed.success) throw new UserError("Check the highlighted fields.", fieldErrors(parsed.error));
    const p = parsed.data;
    if (p.isCombo && p.variants.length !== 1) throw new UserError("A combo has exactly one variant (the combo pack).");
    if (p.isCombo && p.combo.length < 1) throw new UserError("Add the products that go into this combo.", { combo: "Required" });
    const skus = p.variants.map((v) => v.sku);
    if (new Set(skus).size !== skus.length) throw new UserError("Each variant needs its own SKU.", { variants: "Duplicate SKU" });
    for (const v of p.variants) {
      if (v.compareAtPrice != null && v.compareAtPrice <= v.price) throw new UserError(`"Was" price for ${v.label} must be higher than the price, or empty.`);
    }

    const baseSlug = slugify(p.slug || p.nameEn || "") || `product-${Date.now().toString(36)}`;
    let slug = baseSlug;
    for (let n = 2; await db.product.findFirst({ where: { slug, ...(id ? { id: { not: id } } : {}) }, select: { id: true } }); n++) slug = `${baseSlug}-${n}`;

    const clash = await db.variant.findFirst({ where: { sku: { in: skus }, ...(id ? { productId: { not: id } } : {}) }, select: { sku: true } });
    if (clash) throw new UserError(`SKU ${clash.sku} is already used by another product.`, { variants: "SKU in use" });

    const data = {
      name: p.name,
      nameEn: p.nameEn || null,
      slug,
      categoryId: p.categoryId,
      brandId: p.brandId,
      shortDescription: p.shortDescription || null,
      description: p.description,
      isActive: p.isActive,
      isFeatured: p.isFeatured,
      isBestSeller: p.isBestSeller,
      isNew: p.isNew,
      freeDelivery: p.freeDelivery,
      isCombo: p.isCombo,
      origin: p.origin || null,
      ingredients: p.ingredients || null,
      shelfLife: p.shelfLife || null,
      storage: p.storage || null,
      bstiNumber: p.bstiNumber || null,
      seoTitle: p.seoTitle || null,
      seoDescription: p.seoDescription || null,
      sortOrder: p.sortOrder,
    };

    const removedImages: string[] = [];
    const productId = await db.$transaction(async (tx) => {
      const product = id ? await tx.product.update({ where: { id }, data }) : await tx.product.create({ data });

      // images: replace the list, keep track of files no longer used
      const before = await tx.productImage.findMany({ where: { productId: product.id } });
      await tx.productImage.deleteMany({ where: { productId: product.id } });
      if (p.images.length) await tx.productImage.createMany({ data: p.images.map((im, i) => ({ productId: product.id, url: im.url, alt: im.alt || null, sortOrder: i })) });
      for (const b of before) if (!p.images.some((im) => im.url === b.url)) removedImages.push(b.url);

      // variants
      const existing = await tx.variant.findMany({ where: { productId: product.id }, include: { _count: { select: { orderItems: true } } } });
      const keepIds = new Set(p.variants.map((v) => v.id).filter(Boolean) as number[]);
      for (const ex of existing) {
        if (keepIds.has(ex.id)) continue;
        if (ex._count.orderItems > 0 || ex.stockReserved > 0) {
          // has history: hide it instead of deleting
          await tx.variant.update({ where: { id: ex.id }, data: { isActive: false, sku: ex.sku.endsWith("-OLD") ? ex.sku : `${ex.sku}-OLD-${ex.id}` } });
        } else {
          const usedInCombo = await tx.comboItem.count({ where: { componentVariantId: ex.id } });
          if (usedInCombo) throw new UserError(`${ex.label} (${ex.sku}) is part of a combo. Remove it from the combo first.`);
          await tx.variant.delete({ where: { id: ex.id } });
        }
      }
      const savedIds: number[] = [];
      for (const [i, v] of p.variants.entries()) {
        const vd = { label: v.label, sku: v.sku, price: v.price, compareAtPrice: v.compareAtPrice, weightGrams: v.weightGrams, lowStockThreshold: v.lowStockThreshold, isActive: v.isActive, sortOrder: i };
        if (v.id && existing.some((e) => e.id === v.id)) {
          await tx.variant.update({ where: { id: v.id }, data: vd });
          savedIds.push(v.id);
        } else {
          const created = await tx.variant.create({ data: { ...vd, productId: product.id } });
          savedIds.push(created.id);
          if (!p.isCombo && v.openingStock) await adjustStock(tx, created.id, v.openingStock, { reason: "RESTOCK", staffId: staff.id, note: "Opening stock" });
        }
      }

      // combo components live on the single combo variant
      if (p.isCombo) {
        const comboVariantId = savedIds[0];
        if (p.combo.some((c) => savedIds.includes(c.variantId))) throw new UserError("A combo can't contain itself.");
        const comps = await tx.variant.findMany({ where: { id: { in: p.combo.map((c) => c.variantId) } }, include: { comboItems: { select: { id: true } } } });
        if (comps.some((c) => c.comboItems.length)) throw new UserError("A combo can't contain another combo.");
        await tx.comboItem.deleteMany({ where: { comboVariantId } });
        await tx.comboItem.createMany({ data: p.combo.map((c) => ({ comboVariantId, componentVariantId: c.variantId, quantity: c.quantity })) });
      } else {
        await tx.comboItem.deleteMany({ where: { comboVariantId: { in: savedIds } } });
      }
      await audit({ staffId: staff.id, action: id ? "product.update" : "product.create", entity: "Product", entityId: product.id, data: { name: p.name, slug } }, tx);
      return product.id;
    });

    // delete files no other product or banner still uses
    for (const url of removedImages) {
      const inUse = (await db.productImage.count({ where: { url } })) + (await db.banner.count({ where: { image: url } }));
      if (!inUse) await deleteImage(url);
    }
    bump();
    return { message: id ? "Product saved." : "Product created.", data: { id: productId } };
  });
}

export async function toggleProductAction(id: number, field: "isActive" | "isFeatured"): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff(["OWNER", "MANAGER"]);
    const p = await db.product.findUniqueOrThrow({ where: { id } });
    await db.product.update({ where: { id }, data: { [field]: !p[field] } });
    await audit({ staffId: staff.id, action: `product.${field}`, entity: "Product", entityId: id, data: { value: !p[field] } });
    bump();
    return field === "isActive" ? (p.isActive ? `${p.name} hidden from the shop.` : `${p.name} is live.`) : "Updated.";
  });
}

export async function deleteProductAction(id: number): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff(["OWNER", "MANAGER"]);
    const p = await db.product.findUniqueOrThrow({ where: { id }, include: { variants: { include: { _count: { select: { orderItems: true, usedInCombos: true } } } }, images: true } });
    const used = p.variants.some((v) => v._count.orderItems > 0);
    if (used) {
      await db.product.update({ where: { id }, data: { isActive: false } });
      bump();
      return `${p.name} has orders, so it was hidden instead of deleted (order records must be kept).`;
    }
    if (p.variants.some((v) => v._count.usedInCombos > 0)) throw new UserError("This product is part of a combo. Remove it from the combo first.");
    await db.product.delete({ where: { id } });
    for (const im of p.images) if (!(await db.productImage.count({ where: { url: im.url } }))) await deleteImage(im.url);
    await audit({ staffId: staff.id, action: "product.delete", entity: "Product", entityId: id, data: { name: p.name } });
    bump();
    return `${p.name} deleted.`;
  });
}
