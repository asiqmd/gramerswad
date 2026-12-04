import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getCustomerPhone } from "@/lib/session";
import { publicOrder } from "@/lib/order-public";
import { OrderDetails } from "@/components/shop/order-view";

export const metadata: Metadata = { title: "অর্ডারের বিস্তারিত", robots: { index: false } };

export default async function AccountOrderPage({ params }: PageProps<"/account/orders/[number]">) {
  const phone = await getCustomerPhone();
  if (!phone) redirect("/account");
  const { number } = await params;
  const o = await publicOrder({ number, phone });
  if (!o) notFound();
  return (
    <div className="container-x max-w-4xl pt-6">
      <Link href="/account" className="mb-3 inline-flex items-center gap-1 text-sm text-green hover:underline">
        <ArrowLeft className="size-4" /> সব অর্ডার
      </Link>
      <h1 className="mb-4 text-2xl font-extrabold">
        অর্ডার <span className="font-mono">{o.number}</span>
      </h1>
      <OrderDetails o={o} />
    </div>
  );
}
