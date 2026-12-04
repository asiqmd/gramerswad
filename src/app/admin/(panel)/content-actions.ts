"use server";

import { revalidateTag } from "next/cache";
import { requireStaff } from "@/lib/session";
import { db } from "@/lib/db";
import { bool, int, optInt, optStr, run, slugify, str, UserError, type ActionResult } from "@/lib/admin/action";
import { audit } from "@/lib/audit";
import { CATALOG_TAG } from "@/lib/catalog";
import { deleteImage } from "@/lib/media";
import type { ReviewStatus } from "@/generated/prisma/enums";

const bump = () => revalidateTag(CATALOG_TAG, { expire: 0 });
const editors = ["OWNER", "MANAGER"] as const;

function safeLink(v: string | null): string | null {
  if (!v) return null;
  if (v.startsWith("/") && !v.startsWith("//")) return v;
  if (/^https:\/\/[^\s]+$/.test(v)) return v;
  throw new UserError("Link must start with / (a page on this site) or https://", { link: "Invalid link" });
}

// ───────── banners ─────────
export async function saveBannerAction(id: number | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff([...editors]);
    const title = str(fd, "title");
    const image = str(fd, "image");
    if (!title) throw new UserError("Enter a title (also used as the image description).", { title: "Required" });
    if (!image) throw new UserError("Upload an image.", { image: "Required" });
    const position = str(fd, "position");
    if (!["HERO_MAIN", "HERO_SIDE", "STRIP"].includes(position)) throw new UserError("Pick where it shows.");
    const data = { title, subtitle: optStr(fd, "subtitle"), image, link: safeLink(optStr(fd, "link")), position, sortOrder: int(fd, "sortOrder"), isActive: bool(fd, "isActive") };
    const old = id ? await db.banner.findUnique({ where: { id } }) : null;
    const b = id ? await db.banner.update({ where: { id }, data }) : await db.banner.create({ data });
    if (old && old.image !== image && !(await db.banner.count({ where: { image: old.image } }))) await deleteImage(old.image);
    await audit({ staffId: staff.id, action: id ? "banner.update" : "banner.create", entity: "Banner", entityId: b.id });
    bump();
    return "Banner saved.";
  });
}

export async function deleteBannerAction(id: number): Promise<ActionResult> {
  return run(async () => {
    await requireStaff([...editors]);
    const b = await db.banner.delete({ where: { id } });
    if (!(await db.banner.count({ where: { image: b.image } }))) await deleteImage(b.image);
    bump();
    return "Banner deleted.";
  });
}

export async function toggleBannerAction(id: number): Promise<ActionResult> {
  return run(async () => {
    await requireStaff([...editors]);
    const b = await db.banner.findUniqueOrThrow({ where: { id } });
    await db.banner.update({ where: { id }, data: { isActive: !b.isActive } });
    bump();
    return b.isActive ? "Banner hidden." : "Banner shown.";
  });
}

// ───────── home sections ─────────
const SECTION_TYPES = ["CATEGORY", "BEST_SELLING", "NEW", "COMBOS", "OFFERS", "FEATURED"];

export async function saveSectionAction(id: number | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    await requireStaff([...editors]);
    const title = str(fd, "title");
    const type = str(fd, "type");
    if (!title) throw new UserError("Enter the heading.", { title: "Required" });
    if (!SECTION_TYPES.includes(type)) throw new UserError("Pick what the section shows.");
    const categoryId = type === "CATEGORY" ? optInt(fd, "categoryId") : null;
    if (type === "CATEGORY" && !categoryId) throw new UserError("Pick the category.", { categoryId: "Required" });
    const limit = Math.min(24, Math.max(4, int(fd, "limit", 10)));
    const data = { title, type, categoryId, limit, sortOrder: int(fd, "sortOrder"), isActive: bool(fd, "isActive") };
    if (id) await db.homeSection.update({ where: { id }, data });
    else await db.homeSection.create({ data });
    bump();
    return "Section saved.";
  });
}

export async function moveSectionAction(id: number, dir: -1 | 1): Promise<ActionResult> {
  return run(async () => {
    await requireStaff([...editors]);
    const all = await db.homeSection.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });
    const i = all.findIndex((s) => s.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= all.length) return "Already at the edge.";
    [all[i], all[j]] = [all[j], all[i]];
    await db.$transaction(all.map((s, k) => db.homeSection.update({ where: { id: s.id }, data: { sortOrder: k * 10 } })));
    bump();
    return "Order updated.";
  });
}

export async function deleteSectionAction(id: number): Promise<ActionResult> {
  return run(async () => {
    await requireStaff([...editors]);
    await db.homeSection.delete({ where: { id } });
    bump();
    return "Section removed.";
  });
}

// ───────── pages ─────────
export async function savePageAction(id: number | null, fd: FormData): Promise<ActionResult<{ id: number }>> {
  return run(async () => {
    const staff = await requireStaff([...editors]);
    const title = str(fd, "title");
    const content = String(fd.get("content") ?? "");
    const slug = slugify(str(fd, "slug"));
    if (!title) throw new UserError("Enter the title.", { title: "Required" });
    if (!slug) throw new UserError("Enter the URL slug (English).", { slug: "Required" });
    if (content.length > 100000) throw new UserError("The page is too long.");
    const clash = await db.page.findFirst({ where: { slug, ...(id ? { id: { not: id } } : {}) } });
    if (clash) throw new UserError(`/pages/${slug} already exists.`, { slug: "In use" });
    const data = { title, slug, content, isPublished: bool(fd, "isPublished"), showInFooter: bool(fd, "showInFooter"), sortOrder: int(fd, "sortOrder") };
    const p = id ? await db.page.update({ where: { id }, data }) : await db.page.create({ data });
    await audit({ staffId: staff.id, action: id ? "page.update" : "page.create", entity: "Page", entityId: p.id, data: { slug } });
    bump();
    return { message: "Page saved.", data: { id: p.id } };
  });
}

export async function deletePageAction(id: number): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff([...editors]);
    const p = await db.page.delete({ where: { id } });
    await audit({ staffId: staff.id, action: "page.delete", entity: "Page", entityId: id, data: { slug: p.slug } });
    bump();
    return "Page deleted.";
  });
}

// ───────── reviews ─────────
export async function setReviewStatusAction(id: number, status: ReviewStatus): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff([...editors]);
    await db.review.update({ where: { id }, data: { status } });
    await audit({ staffId: staff.id, action: `review.${status.toLowerCase()}`, entity: "Review", entityId: id });
    bump();
    return status === "APPROVED" ? "Review published." : status === "HIDDEN" ? "Review hidden." : "Moved back to pending.";
  });
}

export async function bulkApproveReviewsAction(ids: number[]): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff([...editors]);
    const r = await db.review.updateMany({ where: { id: { in: ids.slice(0, 200) }, status: "PENDING" }, data: { status: "APPROVED" } });
    await audit({ staffId: staff.id, action: "review.bulk_approve", entity: "Review", data: { ids } });
    bump();
    return `${r.count} review${r.count === 1 ? "" : "s"} published.`;
  });
}
