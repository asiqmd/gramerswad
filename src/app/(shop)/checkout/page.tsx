import type { Metadata } from "next";
import { getPlaces } from "@/lib/catalog";
import { getCachedSettings } from "@/lib/settings-cache";
import { getCustomerPhone } from "@/lib/session";
import { db } from "@/lib/db";
import { CheckoutForm } from "./checkout-form";

export const metadata: Metadata = { title: "চেকআউট", robots: { index: false } };

export default async function CheckoutPage() {
  const [places, s, phone] = await Promise.all([getPlaces(), getCachedSettings(), getCustomerPhone()]);
  // a returning, verified customer gets their last delivery details filled in
  let saved: { name: string; phone: string; districtId: number; thanaId: number | null; addressLine: string; email: string } | null = null;
  if (phone) {
    const last = await db.order.findFirst({
      where: { customerPhone: phone },
      orderBy: { createdAt: "desc" },
      select: { customerName: true, customerEmail: true, districtId: true, thanaId: true, addressLine: true },
    });
    if (last) saved = { name: last.customerName, phone, districtId: last.districtId, thanaId: last.thanaId, addressLine: last.addressLine, email: last.customerEmail ?? "" };
  }
  return (
    <div className="container-x pt-4 pb-10 sm:pt-6">
      <h1 className="mb-4 text-2xl font-extrabold text-green sm:text-3xl">অর্ডার সম্পন্ন করুন</h1>
      <CheckoutForm places={places} saved={saved} hotline={s.hotline} />
    </div>
  );
}
