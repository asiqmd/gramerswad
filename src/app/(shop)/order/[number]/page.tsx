import type { Metadata } from "next";
import Link from "next/link";
import { CircleCheck, Phone } from "lucide-react";
import { getDeviceOrders } from "@/lib/session";
import { publicOrder } from "@/lib/order-public";
import { getCachedSettings } from "@/lib/settings-cache";
import { OrderDetails } from "@/components/shop/order-view";
import { PurchaseTracker } from "./purchase-tracker";
import { CopyNumber } from "./copy-number";
import { bnDigits } from "@/lib/bn";

export const metadata: Metadata = { title: "অর্ডার সম্পন্ন", robots: { index: false } };

export default async function OrderPage({ params }: PageProps<"/order/[number]">) {
  const { number } = await params;
  const mine = (await getDeviceOrders()).includes(number);
  const s = await getCachedSettings();
  const o = mine ? await publicOrder({ number }) : null;

  if (!o) {
    return (
      <div className="container-x max-w-xl pt-10 text-center">
        <h1 className="text-2xl font-bold">অর্ডারের বিস্তারিত দেখতে</h1>
        <p className="mt-2 text-muted">অর্ডার নম্বর আর মোবাইল নম্বর দিয়ে ট্র্যাক করুন।</p>
        <Link href="/track" className="btn-green mt-5">
          অর্ডার ট্র্যাক করুন
        </Link>
      </div>
    );
  }

  return (
    <div className="container-x max-w-4xl pt-6">
      <PurchaseTracker number={o.number} total={o.total} items={o.items.map((i) => ({ id: i.variantId, name: i.name, price: i.unitPrice, quantity: i.quantity, variant: i.label }))} />
      <div className="card mb-4 flex flex-col items-center gap-2 bg-green-50 px-4 py-8 text-center">
        <CircleCheck className="size-14 text-green" aria-hidden />
        <h1 className="text-2xl font-extrabold text-green sm:text-3xl">ধন্যবাদ, {o.customerName}! অর্ডার পেয়েছি।</h1>
        <p className="text-[15px] text-muted">
          অর্ডার নম্বর <CopyNumber number={o.number} />
        </p>
        <p className="max-w-md text-[15px]">
          শিগগিরই আমরা <b>{bnDigits(o.customerPhone)}</b> নম্বরে ফোন করে অর্ডারটি নিশ্চিত করব। পণ্য হাতে পেয়ে টাকা দেবেন।
        </p>
        {s.hotline && (
          <a href={`tel:${s.hotline}`} className="mt-1 inline-flex items-center gap-1.5 text-sm text-green underline">
            <Phone className="size-4" aria-hidden /> কোনো প্রশ্ন? কল করুন {bnDigits(s.hotline)}
          </a>
        )}
      </div>
      <OrderDetails o={o} />
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/collections/all" className="btn-green">
          আরও কেনাকাটা করুন
        </Link>
        <Link href="/track" className="btn-outline">
          অর্ডার ট্র্যাক করুন
        </Link>
      </div>
    </div>
  );
}
