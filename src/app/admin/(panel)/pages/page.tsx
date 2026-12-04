import type { Metadata } from "next";
import Link from "next/link";
import { Plus, FileText } from "lucide-react";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { PageHeader, Pill, fmtDate } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Pages" };

export default async function PagesList() {
  await requireStaff(["OWNER", "MANAGER"]);
  const pages = await db.page.findMany({ orderBy: [{ sortOrder: "asc" }, { title: "asc" }] });
  return (
    <>
      <PageHeader
        title="Pages"
        subtitle="About, delivery, refund, terms, privacy, FAQ… Pages marked for the footer appear there."
        actions={
          <Link href="/admin/pages/new" className="btn-green text-sm">
            <Plus className="size-4" /> New page
          </Link>
        }
      />
      <ul className="divide-y divide-line rounded-xl border border-line bg-white">
        {pages.map((p) => (
          <li key={p.id}>
            <Link href={`/admin/pages/${p.id}`} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-stone-50">
              <FileText className="size-4 text-muted" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{p.title}</span>
                <span className="font-mono text-xs text-muted">/pages/{p.slug}</span>
              </span>
              {!p.isPublished && <Pill>Draft</Pill>}
              {p.showInFooter && p.isPublished && <Pill tone="sky">Footer</Pill>}
              <span className="hidden text-xs text-muted sm:inline">Updated {fmtDate(p.updatedAt, false)}</span>
            </Link>
          </li>
        ))}
        {!pages.length && <li className="px-4 py-6 text-sm text-muted">No pages yet.</li>}
      </ul>
    </>
  );
}
