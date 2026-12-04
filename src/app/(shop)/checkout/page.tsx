import type { Metadata } from "next";
import { getPlaces } from "@/lib/catalog";
import { getCachedSettings } from "@/lib/settings-cache";
import { getSavedDelivery } from "@/lib/saved-delivery";
import { CheckoutForm } from "./checkout-form";

export const metadata: Metadata = { title: "চেকআউট", robots: { index: false } };

export default async function CheckoutPage() {
  const [places, s, saved] = await Promise.all([getPlaces(), getCachedSettings(), getSavedDelivery()]);
  return (
    <div className="container-x pt-4 pb-10 sm:pt-6">
      <h1 className="mb-4 text-2xl font-extrabold text-green sm:text-3xl">অর্ডার সম্পন্ন করুন</h1>
      <CheckoutForm places={places} saved={saved} hotline={s.hotline} />
    </div>
  );
}
