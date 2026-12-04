import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { PageHeader } from "@/components/admin/ui";
import { PageEditor } from "./page-editor";

export const metadata: Metadata = { title: "Edit page" };

export default async function EditPage({ params }: PageProps<"/admin/pages/[id]">) {
  await requireStaff(["OWNER", "MANAGER"]);
  const raw = (await params).id;
  const page = raw === "new" ? null : await db.page.findUnique({ where: { id: Number(raw) || 0 } });
  if (raw !== "new" && !page) notFound();
  return (
    <>
      <PageHeader back={{ href: "/admin/pages", label: "Pages" }} title={page?.title ?? "New page"} subtitle={page ? <a href={`/pages/${page.slug}`} target="_blank" rel="noreferrer" className="hover:underline">/pages/{page.slug}</a> : null} />
      <PageEditor page={page ? { id: page.id, title: page.title, slug: page.slug, content: page.content, isPublished: page.isPublished, showInFooter: page.showInFooter, sortOrder: page.sortOrder } : null} />
    </>
  );
}
