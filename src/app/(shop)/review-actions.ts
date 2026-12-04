"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { normalizePhone } from "@/lib/phone";
import { clientIp, hit } from "@/lib/rate-limit";

const schema = z.object({
  productId: z.coerce.number().int().positive(),
  name: z.string().trim().min(2).max(60),
  phone: z.string().trim(),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().min(5).max(1000),
  website: z.string().max(0).optional(), // honeypot
});

export type ReviewState = { ok: boolean; message: string } | null;

/** Reviews go to moderation. A review is marked verified when that phone received the product. */
export async function submitReview(_prev: ReviewState, form: FormData): Promise<ReviewState> {
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: "নাম, রেটিং আর মন্তব্য (কমপক্ষে ৫ অক্ষর) দিন।" };
  const d = parsed.data;
  const phone = normalizePhone(d.phone);
  if (!phone) return { ok: false, message: "সঠিক মোবাইল নম্বর দিন।" };
  const ip = await clientIp();
  if (!hit(`review:${ip}`, 5, 3600).ok || !hit(`review:${phone}`, 3, 3600).ok) {
    return { ok: false, message: "অনেকবার চেষ্টা হয়েছে, কিছুক্ষণ পরে আবার চেষ্টা করুন।" };
  }
  const product = await db.product.findUnique({ where: { id: d.productId }, select: { id: true } });
  if (!product) return { ok: false, message: "পণ্যটি পাওয়া যায়নি।" };
  const order = await db.order.findFirst({
    where: { customerPhone: phone, status: { in: ["DELIVERED", "PARTIAL_DELIVERED"] }, items: { some: { productId: d.productId } } },
    select: { id: true, customerId: true },
  });
  await db.review.create({
    data: {
      productId: d.productId,
      name: d.name,
      rating: d.rating,
      comment: d.comment,
      isVerified: !!order,
      orderId: order?.id ?? null,
      customerId: order?.customerId ?? null,
      status: "PENDING",
    },
  });
  return { ok: true, message: "ধন্যবাদ! যাচাইয়ের পর আপনার রিভিউ দেখা যাবে।" };
}
