import type { Metadata } from "next";
import { getDeviceOrders } from "@/lib/session";
import { TrackForm } from "./track-form";

export const metadata: Metadata = { title: "অর্ডার ট্র্যাক করুন" };

export default async function TrackPage() {
  const recent = await getDeviceOrders();
  return (
    <div className="container-x max-w-4xl pt-6">
      <h1 className="text-2xl font-extrabold text-green sm:text-3xl">অর্ডার ট্র্যাক করুন</h1>
      <p className="mt-1 mb-4 text-muted">অর্ডার নম্বর (এসএমএসে পাঠানো হয়েছে) অথবা অর্ডারে দেওয়া মোবাইল নম্বর লিখুন।</p>
      <TrackForm recent={recent} />
    </div>
  );
}
