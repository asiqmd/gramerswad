import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, Home, Megaphone, Plus, Power } from "lucide-react";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { PageHeader, Pill, fmtDate } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/forms";
import { taka } from "@/lib/money";
import { toggleLandingAction } from "./actions";

export const metadata: Metadata = { title: "Landing pages" };

export default async function LandingList() {
  await requireStaff(["OWNER", "MANAGER"]);
  const [pages, stats] = await Promise.all([
    db.landingPage.findMany({
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      include: { product: { select: { name: true, isActive: true, images: { take: 1, orderBy: { sortOrder: "asc" }, select: { url: true } } } } },
    }),
    db.order.groupBy({ by: ["landingPageId"], where: { landingPageId: { not: null }, status: { notIn: ["CANCELLED", "RETURNED"] } }, _count: true, _sum: { total: true } }),
  ]);
  const statFor = (id: number) => stats.find((s) => s.landingPageId === id);
  return (
    <>
      <PageHeader
        title="Landing pages"
        subtitle="One-product sales pages with the order form built in. Share the link in ads; pages marked “Home” also show on the home page."
        actions={
          <Link href="/admin/landing/new" className="btn-green text-sm">
            <Plus className="size-4" /> New landing page
          </Link>
        }
      />
      {pages.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-line bg-white px-6 py-12 text-center">
          <Megaphone className="size-8 text-kraft" />
          <p className="font-medium">No landing pages yet</p>
          <p className="max-w-md text-sm text-muted">Pick a product, write a headline, add a photo or video and the benefits. Customers order on the same page, cash on delivery.</p>
          <Link href="/admin/landing/new" className="btn-green mt-2 text-sm">
            <Plus className="size-4" /> Create the first one
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-white">
          {pages.map((p) => {
            const s = statFor(p.id);
            const img = p.heroImage ?? p.product.images[0]?.url;
            return (
              <li key={p.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 text-sm ${p.isActive ? "" : "bg-stone-50"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {img ? <img src={img} alt="" className="size-12 shrink-0 rounded-lg bg-cream object-cover" /> : <span className="size-12 shrink-0 rounded-lg bg-cream" />}
                <Link href={`/admin/landing/${p.id}`} className="min-w-0 flex-1 hover:underline">
                  <span className="block truncate font-medium" lang="bn">
                    {p.title}
                  </span>
                  <span className="block truncate text-xs text-muted">
                    <span className="font-mono">/landing/{p.slug}</span> · {p.product.name}
                    {!p.product.isActive && <span className="text-red-700"> (product hidden)</span>}
                  </span>
                </Link>
                <div className="flex flex-wrap items-center gap-1.5">
                  {p.isActive ? <Pill tone="green">Live</Pill> : <Pill>Off</Pill>}
                  {p.showOnHome && p.isActive && <Pill tone="sky">Home</Pill>}
                  {p.offerEndsAt && <Pill tone={p.offerEndsAt < new Date() ? "red" : "amber"}>Offer {p.offerEndsAt < new Date() ? "ended" : "until"} {fmtDate(p.offerEndsAt, false)}</Pill>}
                </div>
                <span className="w-28 text-right text-xs text-muted tabular-nums">
                  <span className="block font-semibold text-ink">{s?._count ?? 0} orders</span>
                  {taka(s?._sum.total ?? 0)}
                </span>
                <div className="flex items-center gap-1">
                  <ActionButton action={toggleLandingAction.bind(null, p.id, "showOnHome")} className="btn-ghost px-2 text-xs" title={p.showOnHome ? "Remove from home page" : "Show on home page"}>
                    <Home className={`size-4 ${p.showOnHome ? "text-sky-700" : "text-muted"}`} />
                  </ActionButton>
                  <ActionButton action={toggleLandingAction.bind(null, p.id, "isActive")} className="btn-ghost px-2 text-xs" title={p.isActive ? "Turn off" : "Turn on"}>
                    <Power className={`size-4 ${p.isActive ? "text-green" : "text-muted"}`} />
                  </ActionButton>
                  {p.isActive && (
                    <a href={`/landing/${p.slug}`} target="_blank" rel="noreferrer" className="btn-ghost px-2" title="Open the page">
                      <ExternalLink className="size-4" />
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
