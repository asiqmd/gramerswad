import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { PageHeader } from "@/components/admin/ui";
import { LandingEditor, type LandingForm } from "./landing-editor";

export const metadata: Metadata = { title: "Edit landing page" };

/** Date → value for <input type="datetime-local"> in Bangladesh time (UTC+6). */
const dhakaLocal = (d: Date) => new Date(d.getTime() + 6 * 3600_000).toISOString().slice(0, 16);

export default async function EditLanding({ params }: PageProps<"/admin/landing/[id]">) {
  await requireStaff(["OWNER", "MANAGER"]);
  const raw = (await params).id;
  const [lp, products] = await Promise.all([
    raw === "new" ? null : db.landingPage.findUnique({ where: { id: Number(raw) || 0 } }),
    db.product.findMany({ orderBy: [{ isActive: "desc" }, { name: "asc" }], select: { id: true, name: true, nameEn: true, slug: true, isActive: true } }),
  ]);
  if (raw !== "new" && !lp) notFound();
  const form: LandingForm | null = lp
    ? {
        id: lp.id,
        slug: lp.slug,
        productId: lp.productId,
        title: lp.title,
        subtitle: lp.subtitle ?? "",
        badge: lp.badge ?? "",
        heroImage: lp.heroImage,
        videoUrl: lp.videoUrl ?? "",
        ctaText: lp.ctaText,
        benefits: Array.isArray(lp.benefits) ? (lp.benefits as string[]).join("\n") : "",
        body: lp.body ?? "",
        gallery: Array.isArray(lp.gallery) ? (lp.gallery as string[]) : [],
        faqs: Array.isArray(lp.faqs) ? (lp.faqs as { q: string; a: string }[]) : [],
        showReviews: lp.showReviews,
        offerEndsAt: lp.offerEndsAt ? dhakaLocal(lp.offerEndsAt) : "",
        isActive: lp.isActive,
        showOnHome: lp.showOnHome,
        sortOrder: lp.sortOrder,
        seoTitle: lp.seoTitle ?? "",
        seoDescription: lp.seoDescription ?? "",
      }
    : null;
  return (
    <>
      <PageHeader
        back={{ href: "/admin/landing", label: "Landing pages" }}
        title={lp?.title ?? "New landing page"}
        subtitle={
          lp ? (
            <a href={`/landing/${lp.slug}`} target="_blank" rel="noreferrer" className="font-mono hover:underline">
              /landing/{lp.slug}
            </a>
          ) : (
            "One product, one page, order form built in."
          )
        }
      />
      <LandingEditor page={form} products={products} />
    </>
  );
}
