"use server";

import { revalidateTag } from "next/cache";
import { requireStaff } from "@/lib/session";
import { db } from "@/lib/db";
import { bool, int, optInt, optStr, run, slugify, str, UserError, type ActionResult } from "@/lib/admin/action";
import { audit } from "@/lib/audit";
import { CATALOG_TAG } from "@/lib/catalog";

const bump = () => revalidateTag(CATALOG_TAG, { expire: 0 });

export async function saveCategoryAction(id: number | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff(["OWNER", "MANAGER"]);
    const name = str(fd, "name");
    const nameEn = optStr(fd, "nameEn");
    if (name.length < 2) throw new UserError("Enter the Bangla name.", { name: "Required" });
    const slug = slugify(str(fd, "slug") || nameEn || "");
    if (!slug) throw new UserError("Enter an English name or a slug for the URL.", { slug: "Required" });
    const parentId = optInt(fd, "parentId");
    if (id && parentId === id) throw new UserError("A category can't be inside itself.", { parentId: "Invalid" });
    if (parentId) {
      const parent = await db.category.findUnique({ where: { id: parentId } });
      if (parent?.parentId) throw new UserError("Only two levels are supported: pick a top-level parent.", { parentId: "Too deep" });
      if (id && (await db.category.count({ where: { parentId: id } }))) throw new UserError("This category has sub-categories, so it must stay top-level.", { parentId: "Has children" });
    }
    const clash = await db.category.findFirst({ where: { slug, ...(id ? { id: { not: id } } : {}) } });
    if (clash) throw new UserError(`The slug "${slug}" is used by ${clash.name}.`, { slug: "In use" });
    const data = {
      name,
      nameEn,
      slug,
      description: optStr(fd, "description"),
      image: optStr(fd, "image"),
      parentId,
      sortOrder: int(fd, "sortOrder"),
      isActive: bool(fd, "isActive"),
      showInNav: bool(fd, "showInNav"),
      isFeatured: bool(fd, "isFeatured"),
    };
    const c = id ? await db.category.update({ where: { id }, data }) : await db.category.create({ data });
    await audit({ staffId: staff.id, action: id ? "category.update" : "category.create", entity: "Category", entityId: c.id, data: { name, slug } });
    bump();
    return id ? "Category saved." : "Category added.";
  });
}

export async function deleteCategoryAction(id: number): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff(["OWNER", "MANAGER"]);
    const c = await db.category.findUniqueOrThrow({ where: { id }, include: { _count: { select: { products: true, children: true } } } });
    if (c._count.products) throw new UserError(`${c.name} still has ${c._count.products} product(s). Move them to another category first.`);
    if (c._count.children) throw new UserError(`${c.name} has sub-categories. Move or delete them first.`);
    await db.category.delete({ where: { id } });
    await audit({ staffId: staff.id, action: "category.delete", entity: "Category", entityId: id, data: { name: c.name } });
    bump();
    return `${c.name} deleted.`;
  });
}

export async function saveBrandAction(id: number | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    await requireStaff(["OWNER", "MANAGER"]);
    const name = str(fd, "name");
    if (name.length < 2) throw new UserError("Enter the brand name.", { name: "Required" });
    const slug = slugify(str(fd, "slug") || name) || `brand-${Date.now().toString(36)}`;
    const clash = await db.brand.findFirst({ where: { slug, ...(id ? { id: { not: id } } : {}) } });
    if (clash) throw new UserError(`The slug "${slug}" is already used.`, { slug: "In use" });
    const data = { name, slug, logo: optStr(fd, "logo") };
    if (id) await db.brand.update({ where: { id }, data });
    else await db.brand.create({ data });
    bump();
    return "Brand saved.";
  });
}

export async function deleteBrandAction(id: number): Promise<ActionResult> {
  return run(async () => {
    await requireStaff(["OWNER", "MANAGER"]);
    await db.brand.delete({ where: { id } }); // products keep working: brandId is set to null
    bump();
    return "Brand deleted.";
  });
}
