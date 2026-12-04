"use server";

import { normalizePhone } from "@/lib/phone";
import { maskOrder, publicOrder, publicOrdersByPhone, type PublicOrder } from "@/lib/order-public";
import { clientIp, hit } from "@/lib/rate-limit";
import { enDigits } from "@/lib/bn";

export type TrackState =
  | { ok: true; kind: "order"; query: string; order: PublicOrder }
  | { ok: true; kind: "phone"; query: string; phone: string; count: number; orders: PublicOrder[] }
  | { ok: false; query: string; message: string }
  | null;

const SHOWN = 20;

/** "GS-261204-0001", "gs 261204 0001", "2612040001" (Bangla digits too) -> "GS-261204-0001" */
function orderNumber(raw: string): string | null {
  const m = raw.toUpperCase().replace(/[^A-Z0-9]/g, "").match(/^(?:GS)?(\d{6})(\d{4})$/);
  return m ? `GS-${m[1]}-${m[2]}` : null;
}

/** One box: an order number shows that order; a mobile number shows all of its orders, newest first. */
export async function trackOrder(_prev: TrackState, form: FormData): Promise<TrackState> {
  // a "recent order" chip submits its own q after the text box's, so the last filled value wins
  const query = (form.getAll("q").map((v) => String(v).trim()).filter(Boolean).pop() ?? "").slice(0, 40);
  const raw = enDigits(query);
  if (!raw) return { ok: false, query, message: "অর্ডার নম্বর বা মোবাইল নম্বর লিখুন" };

  const ip = await clientIp();
  if (!hit(`track:${ip}`, 20, 600).ok) return { ok: false, query, message: "অনেকবার চেষ্টা হয়েছে, কয়েক মিনিট পরে আবার চেষ্টা করুন।" };

  const number = orderNumber(raw);
  if (number) {
    const order = await publicOrder({ number });
    if (!order) return { ok: false, query, message: `${number} নম্বরে কোনো অর্ডার পাওয়া যায়নি। নম্বরটি আবার দেখে লিখুন।` };
    return { ok: true, kind: "order", query, order: maskOrder(order) };
  }

  const phone = normalizePhone(raw);
  if (phone) {
    const { count, orders } = await publicOrdersByPhone(phone, SHOWN);
    if (!count) return { ok: false, query, message: "এই মোবাইল নম্বরে কোনো অর্ডার পাওয়া যায়নি। অর্ডারে যে নম্বর দিয়েছিলেন সেটি লিখুন।" };
    const masked = orders.map(maskOrder);
    return { ok: true, kind: "phone", query, phone: masked[0].customerPhone, count, orders: masked };
  }

  return { ok: false, query, message: "সঠিক অর্ডার নম্বর (যেমন GS-261204-0001) বা মোবাইল নম্বর (01XXXXXXXXX) লিখুন" };
}
