import type { Metadata } from "next";
import Link from "next/link";
import { MessageSquareText } from "lucide-react";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import type { ReviewStatus } from "@/generated/prisma/enums";
import { PageHeader, Pagination, SEARCH_PARAM, withParams, Pill, fmtDate } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/forms";
import { bulkApproveReviewsAction, setReviewStatusAction } from "../content-actions";

export const metadata: Metadata = { title: "Reviews" };
const TABS: { key: ReviewStatus; label: string }[] = [
  { key: "PENDING", label: "Waiting" },
  { key: "APPROVED", label: "Published" },
  { key: "HIDDEN", label: "Hidden" },
];
const PER_PAGE = 30;

export default async function ReviewsPage({ searchParams }: PageProps<"/admin/reviews">) {
  await requireStaff(["OWNER", "MANAGER"]);
  const sp = await searchParams;
  const status = (TABS.find((t) => t.key === SEARCH_PARAM(sp.status))?.key ?? "PENDING") as ReviewStatus;
  const page = Math.max(1, Number(SEARCH_PARAM(sp.page)) || 1);
  const [counts, total, reviews] = await Promise.all([
    db.review.groupBy({ by: ["status"], _count: true }),
    db.review.count({ where: { status } }),
    db.review.findMany({ where: { status }, orderBy: { createdAt: "desc" }, skip: (page - 1) * PER_PAGE, take: PER_PAGE, include: { product: { select: { name: true, slug: true } }, customer: { select: { id: true, phone: true } } } }),
  ]);
  const pendingIds = status === "PENDING" ? reviews.map((r) => r.id) : [];
  return (
    <>
      <PageHeader
        title="Reviews"
        subtitle="Publish genuine reviews, including bad ones; the guidelines don't allow removing honest negative reviews. Hide only spam, abuse or personal details."
        actions={
          pendingIds.length > 1 && (
            <ActionButton className="btn-outline text-sm" action={bulkApproveReviewsAction.bind(null, pendingIds)} confirm={{ title: `Publish all ${pendingIds.length} on this page?`, body: "Read them first: hide spam or abuse before publishing in bulk.", confirmLabel: "Publish all" }}>
              Publish all on this page
            </ActionButton>
          )
        }
      />
      <div className="mb-3 flex gap-1" role="tablist">
        {TABS.map((t) => (
          <Link key={t.key} role="tab" aria-selected={status === t.key} href={withParams("/admin/reviews", {}, { status: t.key })} className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm ${status === t.key ? "bg-green text-white" : "hover:bg-black/5"}`}>
            {t.label}
            <span className={`rounded-full px-1.5 text-xs tabular-nums ${status === t.key ? "bg-white/20" : "bg-stone-200/70 text-muted"}`}>{counts.find((c) => c.status === t.key)?._count ?? 0}</span>
          </Link>
        ))}
      </div>
      <div className="rounded-xl border border-line bg-white">
        {reviews.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-16 text-center text-muted">
            <MessageSquareText className="size-10 text-kraft" /> Nothing here.
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {reviews.map((r) => (
              <li key={r.id} className="flex flex-col gap-3 p-4 sm:flex-row">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-amber-500" aria-label={`${r.rating} out of 5`}>
                      {"★".repeat(r.rating)}
                      <span className="text-stone-300">{"★".repeat(5 - r.rating)}</span>
                    </span>
                    <span className="font-medium">{r.name}</span>
                    {r.isVerified && <Pill tone="green">Verified buyer</Pill>}
                    <span className="text-xs text-muted">{fmtDate(r.createdAt)}</span>
                  </p>
                  <p className="mt-1 text-sm whitespace-pre-line" lang="bn">
                    {r.comment}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    on{" "}
                    <a href={`/products/${r.product.slug}`} target="_blank" rel="noreferrer" className="text-green hover:underline">
                      {r.product.name}
                    </a>
                    {r.customer && (
                      <>
                        {" "}
                        · <Link href={`/admin/customers/${r.customer.id}`} className="hover:underline">{r.customer.phone}</Link>
                      </>
                    )}
                  </p>
                </div>
                <div className="flex gap-2 sm:flex-col">
                  {r.status !== "APPROVED" && (
                    <ActionButton className="btn-green py-1.5 text-sm" action={setReviewStatusAction.bind(null, r.id, "APPROVED")}>
                      Publish
                    </ActionButton>
                  )}
                  {r.status !== "HIDDEN" && (
                    <ActionButton className="btn-ghost py-1.5 text-sm" action={setReviewStatusAction.bind(null, r.id, "HIDDEN")}>
                      Hide
                    </ActionButton>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <Pagination base="/admin/reviews" params={{ status }} page={page} pages={Math.ceil(total / PER_PAGE)} total={total} />
      </div>
    </>
  );
}
