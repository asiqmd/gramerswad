"use server";

import { normalizePhone } from "@/lib/phone";
import { publicOrder, type PublicOrder } from "@/lib/order-public";
import { clientIp, hit } from "@/lib/rate-limit";
import { enDigits } from "@/lib/bn";

export type TrackState = { ok: true; order: PublicOrder } | { ok: false; message: string } | null;

export async function trackOrder(_prev: TrackState, form: FormData): Promise<TrackState> {
  const number = enDigits(String(form.get("number") ?? ""))
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
  const phone = normalizePhone(String(form.get("phone") ?? ""));
  if (!/^GS-\d{6}-\d{4}$/.test(number)) return { ok: false, message: "অর্ডার নম্বর লিখুন, যেমন GS-261204-0001" };
  if (!phone) return { ok: false, message: "অর্ডারে দেওয়া মোবাইল নম্বরটি লিখুন" };
  const ip = await clientIp();
  if (!hit(`track:${ip}`, 20, 600).ok) return { ok: false, message: "অনেকবার চেষ্টা হয়েছে, কয়েক মিনিট পরে আবার চেষ্টা করুন।" };
  const order = await publicOrder({ number, phone });
  if (!order) return { ok: false, message: "এই নম্বর আর মোবাইল দিয়ে কোনো অর্ডার পাওয়া যায়নি।" };
  return { ok: true, order };
}
