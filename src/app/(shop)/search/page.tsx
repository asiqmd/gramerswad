import type { Metadata } from "next";
import { Listing, parseListParams } from "@/components/shop/listing";
import { SearchTracker } from "@/components/shop/trackers";

export const metadata: Metadata = { title: "খুঁজুন", robots: { index: false } };

export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  const sp = await searchParams;
  const { q } = parseListParams(sp);
  return (
    <>
      {q && <SearchTracker q={q} />}
      <Listing
        title={q ? `“${q}” এর ফলাফল` : "সব পণ্য"}
        crumbs={[{ href: `/search${q ? `?q=${encodeURIComponent(q)}` : ""}`, label: "খুঁজুন" }]}
        base="/search"
        query={{ category: "all", q }}
        sp={sp}
      />
    </>
  );
}
