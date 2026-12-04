"use server";

import { cookies } from "next/headers";
import { after } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { availableQty } from "@/lib/inventory";
import { normalizePhone } from "@/lib/phone";
import { priceCart } from "@/lib/pricing";
import { getSettings } from "@/lib/settings";
import { CheckoutError, findCoupon, placeOrder, resolveZone } from "@/lib/order-service";
import { issueOtp, OTP_MESSAGES, verifyOtp } from "@/lib/otp";
import { getCustomerPhone, rememberOrder, setCustomerPhone } from "@/lib/session";
import { clientIp, hit, userAgent } from "@/lib/rate-limit";
import { capiPurchase } from "@/lib/capi";
import { taka } from "@/lib/money";

const itemsSchema = z
  .array(z.object({ variantId: z.number().int().positive(), quantity: z.number().int().min(1).max(50) }))
  .max(60);

// ───────────────────────────── live quote ─────────────────────────────

export type QuoteLine = {
  variantId: number;
  slug: string;
  name: string;
  label: string;
  image: string | null;
  price: number;
  compareAtPrice: number | null;
  quantity: number;
  available: number;
  lineTotal: number;
  problem: null | "gone" | "short";
};

export type Quote = {
  lines: QuoteLine[];
  subtotal: number;
  discount: number;
  deliveryFee: number;
  total: number;
  freeDeliveryReason: string | null;
  zone: { name: string; etaText: string } | null;
  coupon: { code: string; description: string | null } | null;
  couponError: string | null;
  minOrderError: string | null;
  canOrder: boolean;
};

export async function quoteCheckout(input: {
  items: { variantId: number; quantity: number }[];
  districtId?: number | null;
  thanaId?: number | null;
  couponCode?: string | null;
  phone?: string | null;
}): Promise<Quote> {
  const items = itemsSchema.parse(input.items);
  const settings = await getSettings();
  const ids = [...new Set(items.map((i) => i.variantId))];
  const variants = ids.length
    ? await db.variant.findMany({
        where: { id: { in: ids } },
        include: {
          product: { select: { name: true, slug: true, isActive: true, freeDelivery: true, images: { orderBy: { sortOrder: "asc" }, take: 1 } } },
          comboItems: { include: { componentVariant: { select: { stockOnHand: true, stockReserved: true } } } },
        },
      })
    : [];
  const byId = new Map(variants.map((v) => [v.id, v]));
  const lines: QuoteLine[] = [];
  const pricing = [];
  for (const it of items) {
    const v = byId.get(it.variantId);
    if (!v) continue;
    const ok = v.isActive && v.product.isActive;
    const available = ok ? availableQty(v, v.comboItems) : 0;
    const problem = !ok || available <= 0 ? "gone" : available < it.quantity ? "short" : null;
    lines.push({
      variantId: v.id,
      slug: v.product.slug,
      name: v.product.name,
      label: v.label,
      image: v.product.images[0]?.url ?? null,
      price: v.price,
      compareAtPrice: v.compareAtPrice,
      quantity: it.quantity,
      available,
      lineTotal: v.price * it.quantity,
      problem,
    });
    if (problem !== "gone") pricing.push({ variantId: v.id, unitPrice: v.price, quantity: it.quantity, weightGrams: v.weightGrams, freeDelivery: v.product.freeDelivery });
  }

  const place = input.districtId ? await resolveZone(input.districtId, input.thanaId ?? null) : null;
  const phone = input.phone ? normalizePhone(input.phone) : null;
  const { coupon, error } = input.couponCode ? await findCoupon(input.couponCode, phone) : { coupon: null, error: null };
  const priced = priceCart({
    lines: pricing,
    zone: place?.zone ?? null,
    coupon: coupon ? { code: coupon.code, type: coupon.type, value: coupon.value, minSubtotal: coupon.minSubtotal, maxDiscount: coupon.maxDiscount } : null,
    freeDeliveryThreshold: settings.freeDeliveryThreshold,
  });
  const couponError = error ?? (priced.couponError && coupon ? `এই কুপনের জন্য কমপক্ষে ${taka(coupon.minSubtotal)} এর পণ্য কিনতে হবে` : null);
  const minOrderError = settings.minOrderAmount > 0 && priced.subtotal < settings.minOrderAmount ? `কমপক্ষে ${taka(settings.minOrderAmount)} এর অর্ডার করতে হবে` : null;
  return {
    lines,
    subtotal: priced.subtotal,
    discount: priced.discount,
    deliveryFee: priced.deliveryFee,
    total: priced.total,
    freeDeliveryReason: priced.freeDeliveryReason,
    zone: place ? { name: place.zone.name, etaText: place.zone.etaText } : null,
    coupon: coupon && !couponError ? { code: coupon.code, description: coupon.description } : null,
    couponError,
    minOrderError,
    canOrder: lines.length > 0 && lines.every((l) => !l.problem) && !minOrderError,
  };
}

// ───────────────────────────── abandoned checkout capture ─────────────────────────────

export async function saveCheckoutDraft(input: {
  token: string;
  phone: string;
  name?: string;
  addressLine?: string;
  districtId?: number | null;
  items: { variantId: number; quantity: number }[];
}) {
  const phone = normalizePhone(input.phone);
  if (!phone || !/^[a-zA-Z0-9-]{16,64}$/.test(input.token)) return;
  const ip = await clientIp();
  if (!hit(`draft:${ip}`, 60, 3600).ok) return;
  const items = itemsSchema.safeParse(input.items);
  if (!items.success || !items.data.length) return;
  const variants = await db.variant.findMany({
    where: { id: { in: items.data.map((i) => i.variantId) } },
    select: { id: true, price: true, label: true, product: { select: { name: true } } },
  });
  const snapshot = items.data
    .map((i) => {
      const v = variants.find((x) => x.id === i.variantId);
      return v ? { variantId: v.id, quantity: i.quantity, name: v.product.name, label: v.label, price: v.price } : null;
    })
    .filter(Boolean) as { variantId: number; quantity: number; name: string; label: string; price: number }[];
  const subtotal = snapshot.reduce((s, l) => s + l.price * l.quantity, 0);
  const data = {
    phone,
    name: input.name?.trim().slice(0, 80) || null,
    addressLine: input.addressLine?.trim().slice(0, 300) || null,
    districtId: input.districtId ?? null,
    items: snapshot,
    subtotal,
  };
  const existing = await db.abandonedCheckout.findUnique({ where: { token: input.token } });
  if (existing && existing.status === "CONVERTED") return;
  await db.abandonedCheckout.upsert({
    where: { token: input.token },
    create: { token: input.token, ...data },
    update: { ...data, ...(existing?.status === "DISMISSED" ? { status: "OPEN" } : {}) },
  });
}

// ───────────────────────────── OTP ─────────────────────────────

export async function requestCheckoutOtp(rawPhone: string) {
  const phone = normalizePhone(rawPhone);
  if (!phone) return { ok: false, message: "সঠিক মোবাইল নম্বর দিন।" };
  const ip = await clientIp();
  if (!hit(`otp-ip:${ip}`, 15, 3600).ok) return { ok: false, message: OTP_MESSAGES.LIMIT };
  const r = await issueOtp(phone, "CHECKOUT", ip);
  if (!r.ok) return { ok: false, message: OTP_MESSAGES[r.reason], retryAfter: r.retryAfter };
  return { ok: true, message: r.sent ? "কোড পাঠানো হয়েছে।" : "এসএমএস পাঠাতে সমস্যা হচ্ছে, একটু পরে আবার চেষ্টা করুন।", devCode: r.devCode };
}

async function needsOtp(phone: string): Promise<boolean> {
  const s = await getSettings();
  if (s.otpMode === "off") return false;
  if ((await getCustomerPhone()) === phone) return false; // verified on this device before
  if (s.otpMode === "all") return true;
  const c = await db.customer.findUnique({ where: { phone }, select: { phoneVerifiedAt: true, id: true } });
  if (c?.phoneVerifiedAt) return false;
  if (c) {
    const delivered = await db.order.count({ where: { customerId: c.id, status: { in: ["DELIVERED", "PARTIAL_DELIVERED"] } } });
    if (delivered > 0) return false;
  }
  return true;
}

// ───────────────────────────── place order ─────────────────────────────

const orderSchema = z.object({
  idempotencyKey: z.string().min(16).max(64),
  name: z.string().trim().min(2, "আপনার নাম লিখুন").max(80),
  phone: z.string().trim().min(10).max(20),
  email: z.union([z.literal(""), z.email("সঠিক ইমেইল দিন")]).optional(),
  districtId: z.number().int().positive("জেলা নির্বাচন করুন"),
  thanaId: z.number().int().positive().nullable().optional(),
  addressLine: z.string().trim().min(6, "পূর্ণ ঠিকানা লিখুন (বাসা, রোড, এলাকা)").max(300),
  note: z.string().trim().max(200).optional(),
  couponCode: z.string().trim().max(40).optional(),
  items: itemsSchema.min(1),
  otp: z.string().trim().max(10).optional(),
  elapsedMs: z.number().int().min(0).optional(),
  draftToken: z.string().max(64).optional(),
  acceptTerms: z.literal(true, { error: "শর্তাবলিতে সম্মতি দিন" }),
  pageUrl: z.string().max(500).optional(),
  landingPageId: z.number().int().positive().optional(),
});

export type PlaceResult =
  | { ok: true; number: string }
  | { ok: false; needOtp: true; message: string; devCode?: string }
  | { ok: false; needOtp?: false; message: string; field?: string; refreshCart?: boolean };

export async function placeOrderAction(raw: unknown): Promise<PlaceResult> {
  const parsed = orderSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, message: issue?.message?.match(/[ঀ-৿]/) ? issue.message : "ফর্মের তথ্য ঠিকমতো দিন।", field: String(issue?.path[0] ?? "") };
  }
  const d = parsed.data;
  const phone = normalizePhone(d.phone);
  if (!phone) return { ok: false, message: "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)", field: "phone" };

  const ip = await clientIp();
  const ua = await userAgent();
  if (!hit(`order-ip:${ip}`, 12, 3600).ok) return { ok: false, message: "অল্প সময়ে অনেকগুলো অর্ডার হয়েছে। আমাদের হটলাইনে ফোন করুন।" };

  // already placed with this key? (double tap, network retry)
  const dup = await db.order.findUnique({ where: { idempotencyKey: d.idempotencyKey }, select: { number: true } });
  if (dup) {
    await rememberOrder(dup.number);
    return { ok: true, number: dup.number };
  }

  if (await needsOtp(phone)) {
    if (!d.otp) {
      const r = await requestCheckoutOtp(phone);
      return { ok: false, needOtp: true, message: r.ok ? `${phone} নম্বরে একটি কোড পাঠানো হয়েছে।` : r.message, devCode: r.ok ? r.devCode : undefined };
    }
    const v = await verifyOtp(phone, "CHECKOUT", d.otp);
    if (v !== "OK") return { ok: false, needOtp: true, message: OTP_MESSAGES[v] };
    await setCustomerPhone(phone);
  }

  // orders from a landing page are attributed to it (only for its own product)
  let landingPageId: number | null = null;
  if (d.landingPageId) {
    const lp = await db.landingPage.findFirst({ where: { id: d.landingPageId, isActive: true }, select: { id: true, productId: true } });
    if (lp) {
      const own = await db.variant.count({ where: { id: { in: d.items.map((i) => i.variantId) }, productId: lp.productId } });
      if (own === d.items.length) landingPageId = lp.id;
    }
  }

  try {
    const { order } = await placeOrder({
      idempotencyKey: d.idempotencyKey,
      name: d.name,
      phone,
      email: d.email || null,
      districtId: d.districtId,
      thanaId: d.thanaId ?? null,
      addressLine: d.addressLine,
      note: d.note || null,
      couponCode: d.couponCode || null,
      items: d.items,
      ip,
      userAgent: ua,
      elapsedMs: d.elapsedMs ?? null,
      source: landingPageId ? "landing" : "web",
      landingPageId,
      abandonedToken: d.draftToken ?? null,
    });
    await db.customer.updateMany({ where: { phone, phoneVerifiedAt: null }, data: d.otp ? { phoneVerifiedAt: new Date() } : {} });
    await rememberOrder(order.number);
    const jar = await cookies();
    const items = await db.orderItem.findMany({ where: { orderId: order.id }, select: { variantId: true, quantity: true, unitPrice: true } });
    after(() =>
      capiPurchase({
        number: order.number,
        total: order.total,
        phone,
        name: d.name,
        district: order.districtName,
        items,
        ip,
        userAgent: ua,
        fbp: jar.get("_fbp")?.value,
        fbc: jar.get("_fbc")?.value,
        url: d.pageUrl,
      }),
    );
    return { ok: true, number: order.number };
  } catch (e) {
    if (e instanceof CheckoutError) {
      const fieldByCode: Record<string, string> = { PHONE: "phone", LOCATION: "districtId", COUPON: "couponCode" };
      return { ok: false, message: e.message, field: fieldByCode[e.code], refreshCart: e.code === "OUT_OF_STOCK" || e.code === "UNAVAILABLE" };
    }
    console.error("placeOrder failed", e);
    return { ok: false, message: "দুঃখিত, অর্ডার নিতে সমস্যা হয়েছে। আবার চেষ্টা করুন বা আমাদের ফোন করুন।" };
  }
}
