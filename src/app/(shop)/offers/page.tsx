import type { Metadata } from "next";
import { Listing } from "@/components/shop/listing";

export const metadata: Metadata = { title: "অফার", description: "ছাড়ে পাওয়া যাচ্ছে এমন সব পণ্য।" };

export default async function OffersPage({ searchParams }: PageProps<"/offers">) {
  return (
    <Listing
      title="অফার"
      description="এখন ছাড়ে পাওয়া যাচ্ছে এমন পণ্য।"
      crumbs={[{ href: "/offers", label: "অফার" }]}
      base="/offers"
      query={{ category: "all", offers: true }}
      sp={await searchParams}
    />
  );
}
