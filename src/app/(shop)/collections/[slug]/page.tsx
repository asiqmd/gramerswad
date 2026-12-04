import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCategory } from "@/lib/catalog";
import { Listing } from "@/components/shop/listing";

export async function generateMetadata({ params }: PageProps<"/collections/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  if (slug === "all") return { title: "সব পণ্য", alternates: { canonical: "/collections/all" } };
  const c = await getCategory(slug);
  if (!c) return { title: "পাওয়া যায়নি" };
  return {
    title: c.name,
    description: c.description ?? `${c.name} — গ্রামের স্বাদ থেকে খাঁটি ${c.name}। সারা দেশে ক্যাশ অন ডেলিভারি।`,
    alternates: { canonical: `/collections/${c.slug}` },
  };
}

export default async function CollectionPage({ params, searchParams }: PageProps<"/collections/[slug]">) {
  const { slug } = await params;
  const sp = await searchParams;
  if (slug === "all") {
    return <Listing title="সব পণ্য" crumbs={[{ href: "/collections/all", label: "সব পণ্য" }]} base="/collections/all" query={{ category: "all" }} sp={sp} />;
  }
  const c = await getCategory(slug);
  if (!c) notFound();
  const crumbs = [
    ...(c.parent ? [{ href: `/collections/${c.parent.slug}`, label: c.parent.name }] : []),
    { href: `/collections/${c.slug}`, label: c.name },
  ];
  return (
    <Listing
      title={c.name}
      description={c.description}
      crumbs={crumbs}
      base={`/collections/${c.slug}`}
      query={{ category: c.slug }}
      sp={sp}
      subcategories={c.children.map((ch) => ({ slug: ch.slug, name: ch.name }))}
    />
  );
}
