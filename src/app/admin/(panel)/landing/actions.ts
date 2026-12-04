"use server";

import { revalidateTag } from "next/cache";
import { requireStaff } from "@/lib/session";
import { db } from "@/lib/db";
import { bool, int, optStr, run, slugify, str, UserError, type ActionResult } from "@/lib/admin/action";
import { audit } from "@/lib/audit";
import { CATALOG_TAG } from "@/lib/catalog";
import { deleteImage } from "@/lib/media";
import { parseVideo } from "@/lib/landing-shared";

const editors = ["OWNER", "MANAGER"] as const;
const bump = () => revalidateTag(CATALOG_TAG, { expire: 0 });
const mediaUrl = (v: string) => v.startsWith("/media/") || v.startsWith("/img/");

/** Images used by any landing page, banner or product (so we never delete a shared file). */
async function stillUsed(url: string) {
  const [lp, banner, img] = await Promise.all([
    db.landingPage.count({ where: { OR: [{ heroImage: url }, { gallery: { array_contains: [url] } }] } }),
    db.banner.count({ where: { image: url } }),
    db.productImage.count({ where: { url } }),
  ]);
  return lp + banner + img > 0;
}

export async function saveLandingAction(id: number | null, fd: FormData): Promise<ActionResult<{ id: number }>> {
  return run(async () => {
    const staff = await requireStaff([...editors]);
    const title = str(fd, "title");
    const slug = slugify(str(fd, "slug"));
    const productId = int(fd, "productId");
    if (!title) throw new UserError("Enter the headline.", { title: "Required" });
    if (title.length > 140) throw new UserError("Keep the headline under 140 characters.", { title: "Too long" });
    if (!slug) throw new UserError("Enter the URL slug (English letters).", { slug: "Required" });
    const product = productId ? await db.product.findUnique({ where: { id: productId }, select: { id: true } }) : null;
    if (!product) throw new UserError("Pick the product this page sells.", { productId: "Required" });
    const clash = await db.landingPage.findFirst({ where: { slug, ...(id ? { id: { not: id } } : {}) } });
    if (clash) throw new UserError(`/landing/${slug} is already used.`, { slug: "In use" });

    const videoUrl = optStr(fd, "videoUrl");
    if (videoUrl && !parseVideo(videoUrl)) {
      throw new UserError("Use a YouTube or Facebook video link, or an https link ending in .mp4.", { videoUrl: "Not a supported video link" });
    }
    const heroImage = optStr(fd, "heroImage");
    if (heroImage && !mediaUrl(heroImage)) throw new UserError("Upload the hero image.");
    const gallery = fd
      .getAll("gallery")
      .map(String)
      .filter((u) => u && mediaUrl(u))
      .slice(0, 12);
    const benefits = str(fd, "benefits")
      .split("\n")
      .map((l) => l.replace(/^[-•*✓✔\s]+/, "").trim())
      .filter(Boolean)
      .slice(0, 12);
    const qs = fd.getAll("faqQ").map((v) => String(v).trim());
    const as = fd.getAll("faqA").map((v) => String(v).trim());
    const faqs = qs.map((q, i) => ({ q, a: as[i] ?? "" })).filter((f) => f.q && f.a).slice(0, 15);
    const body = String(fd.get("body") ?? "").trim();
    if (body.length > 20000) throw new UserError("The description is too long.");

    const endRaw = str(fd, "offerEndsAt");
    let offerEndsAt: Date | null = null;
    if (endRaw) {
      // datetime-local, entered in Bangladesh time
      offerEndsAt = new Date(`${endRaw.length === 16 ? endRaw + ":00" : endRaw}+06:00`);
      if (Number.isNaN(offerEndsAt.getTime())) throw new UserError("Offer end time isn't a valid date.", { offerEndsAt: "Invalid" });
    }

    const data = {
      title,
      slug,
      productId: product.id,
      subtitle: optStr(fd, "subtitle"),
      badge: optStr(fd, "badge"),
      heroImage,
      videoUrl,
      ctaText: str(fd, "ctaText").slice(0, 40) || "এখনই অর্ডার করুন",
      benefits,
      body: body || null,
      gallery,
      faqs,
      showReviews: bool(fd, "showReviews"),
      offerEndsAt,
      isActive: bool(fd, "isActive"),
      showOnHome: bool(fd, "showOnHome"),
      sortOrder: int(fd, "sortOrder"),
      seoTitle: optStr(fd, "seoTitle"),
      seoDescription: optStr(fd, "seoDescription"),
    };
    const old = id ? await db.landingPage.findUnique({ where: { id } }) : null;
    const lp = id ? await db.landingPage.update({ where: { id }, data }) : await db.landingPage.create({ data });

    // remove images this page no longer uses (and nothing else uses)
    if (old) {
      const before = [old.heroImage, ...((old.gallery as string[] | null) ?? [])].filter((u): u is string => !!u && u.startsWith("/media/landing/"));
      const now = new Set([heroImage, ...gallery]);
      for (const u of before) if (!now.has(u) && !(await stillUsed(u))) await deleteImage(u);
    }
    await audit({ staffId: staff.id, action: id ? "landing.update" : "landing.create", entity: "LandingPage", entityId: lp.id, data: { slug } });
    bump();
    return { message: "Landing page saved.", data: { id: lp.id } };
  });
}

export async function deleteLandingAction(id: number): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff([...editors]);
    const lp = await db.landingPage.delete({ where: { id } });
    const imgs = [lp.heroImage, ...((lp.gallery as string[] | null) ?? [])].filter((u): u is string => !!u && u.startsWith("/media/landing/"));
    for (const u of imgs) if (!(await stillUsed(u))) await deleteImage(u);
    await audit({ staffId: staff.id, action: "landing.delete", entity: "LandingPage", entityId: id, data: { slug: lp.slug } });
    bump();
    return "Landing page deleted. Its orders keep their history.";
  });
}

export async function toggleLandingAction(id: number, field: "isActive" | "showOnHome"): Promise<ActionResult> {
  return run(async () => {
    await requireStaff([...editors]);
    const lp = await db.landingPage.findUniqueOrThrow({ where: { id } });
    await db.landingPage.update({ where: { id }, data: { [field]: !lp[field] } });
    bump();
    if (field === "isActive") return lp.isActive ? "Page turned off." : "Page is live.";
    return lp.showOnHome ? "Removed from the home page." : "Shown on the home page.";
  });
}
