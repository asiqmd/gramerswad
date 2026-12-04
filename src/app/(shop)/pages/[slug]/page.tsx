import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPage } from "@/lib/catalog";
import { Markdown } from "@/components/markdown";

export async function generateMetadata({ params }: PageProps<"/pages/[slug]">): Promise<Metadata> {
  const p = await getPage((await params).slug);
  return p ? { title: p.title, alternates: { canonical: `/pages/${p.slug}` } } : { title: "পাওয়া যায়নি" };
}

export default async function CmsPage({ params }: PageProps<"/pages/[slug]">) {
  const p = await getPage((await params).slug);
  if (!p) notFound();
  return (
    <article className="container-x max-w-3xl pt-6">
      <h1 className="text-2xl font-extrabold text-green sm:text-3xl">{p.title}</h1>
      <p className="mt-1 text-xs text-muted">
        সর্বশেষ হালনাগাদ: {new Date(p.updatedAt).toLocaleDateString("bn-BD", { day: "numeric", month: "long", year: "numeric" })}
      </p>
      <div className="card mt-5 p-5 sm:p-8">
        <Markdown source={p.content} />
      </div>
    </article>
  );
}
