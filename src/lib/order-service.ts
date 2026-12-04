/**
 * The only place orders are created or changed. Every write runs in one database transaction,
 * locks what it touches, keeps stock in step (see inventory.ts), and records an OrderEvent.
 */
import type { OrderStatus } from "@/generated/prisma/enums";
import { db, type Tx } from "./db";
import { audit } from "./audit";
import { normalizePhone } from "./phone";
import { priceCart, type PricingCoupon, type PricingLine } from "./pricing";
import { canTransition, PRE_SHIP, STATUS_LABEL_EN } from "./order-status";
import {
  diffNeeds,
  expandLines,
  OutOfStockError,
  releaseStock,
  reserveStock,
  restockReturn,
  shipStock,
} from "./inventory";
import { getSettings } from "./settings";
import { sendSms, smsText } from "./sms";
import { taka } from "./money";

// ───────────────────────────── errors ─────────────────────────────

export type CheckoutErrorCode =
  | "INVALID"
  | "PHONE"
  | "EMPTY"
  | "UNAVAILABLE"
  | "OUT_OF_STOCK"
  | "BLOCKED"
  | "TOO_MANY"
  | "COUPON"
  | "MIN_ORDER"
  | "LOCATION";

export class CheckoutError extends Error {
  constructor(
    public code: CheckoutErrorCode,
    message: string, // Bangla, shown to the customer
    public details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "CheckoutError";
  }
}

export class OrderActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OrderActionError";
  }
}

// ───────────────────────────── helpers ─────────────────────────────

function dhakaDay(d = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    year: "2-digit",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get("year")}${get("month")}${get("day")}`;
}

async function nextOrderNumber(tx: Tx): Promise<string> {
  const day = dhakaDay();
  const rows = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO "OrderCounter" (day, value) VALUES (${day}, 1)
    ON CONFLICT (day) DO UPDATE SET value = "OrderCounter".value + 1
    RETURNING value`;
  return `GS-${day}-${String(rows[0].value).padStart(4, "0")}`;
}

export async function resolveZone(districtId: number, thanaId?: number | null, client: Tx | typeof db = db) {
  const district = await client.district.findUnique({ where: { id: districtId }, include: { zone: true } });
  if (!district) return null;
  let thana = null;
  if (thanaId) {
    thana = await client.thana.findFirst({ where: { id: thanaId, districtId }, include: { zone: true } });
  }
  return { district, thana, zone: thana?.zone ?? district.zone };
}

export async function findCoupon(code: string | null | undefined, phone?: string | null) {
  if (!code) return { coupon: null, error: null as string | null };
  const c = await db.coupon.findUnique({ where: { code: code.trim().toUpperCase() } });
  const now = new Date();
  if (!c || !c.isActive) return { coupon: null, error: "কুপনটি সঠিক নয়" };
  if (c.startsAt && c.startsAt > now) return { coupon: null, error: "কুপনটি এখনো চালু হয়নি" };
  if (c.endsAt && c.endsAt < now) return { coupon: null, error: "কুপনের মেয়াদ শেষ" };
  if (c.usageLimit != null && c.usedCount >= c.usageLimit) return { coupon: null, error: "কুপনটি আর ব্যবহার করা যাবে না" };
  if (phone && c.perCustomerLimit != null) {
    const used = await db.order.count({
      where: { couponId: c.id, customerPhone: phone, status: { not: "CANCELLED" } },
    });
    if (used >= c.perCustomerLimit) return { coupon: null, error: "এই কুপনটি আপনি আগেই ব্যবহার করেছেন" };
  }
  return { coupon: c, error: null };
}

function toPricingCoupon(c: { code: string; type: PricingCoupon["type"]; value: number; minSubtotal: number; maxDiscount: number | null }): PricingCoupon {
  return { code: c.code, type: c.type, value: c.value, minSubtotal: c.minSubtotal, maxDiscount: c.maxDiscount };
}

/** Load sellable variants for a cart and build pricing lines. Throws CheckoutError if anything is off. */
export async function loadCartLines(items: { variantId: number; quantity: number }[]) {
  const merged = new Map<number, number>();
  for (const it of items) {
    if (!Number.isInteger(it.variantId) || !Number.isInteger(it.quantity) || it.quantity < 1 || it.quantity > 50) {
      throw new CheckoutError("INVALID", "কার্টে ভুল পরিমাণ আছে");
    }
    merged.set(it.variantId, (merged.get(it.variantId) ?? 0) + it.quantity);
  }
  if (!merged.size) throw new CheckoutError("EMPTY", "কার্ট খালি");
  const variants = await db.variant.findMany({
    where: { id: { in: [...merged.keys()] } },
    include: { product: { select: { id: true, name: true, isActive: true, freeDelivery: true, isCombo: true } } },
  });
  const byId = new Map(variants.map((v) => [v.id, v]));
  const lines: (PricingLine & { productId: number; productName: string; label: string; sku: string; isCombo: boolean })[] = [];
  for (const [variantId, quantity] of merged) {
    const v = byId.get(variantId);
    if (!v || !v.isActive || !v.product.isActive) {
      throw new CheckoutError("UNAVAILABLE", "কার্টের একটি পণ্য এখন আর পাওয়া যাচ্ছে না", { variantId });
    }
    lines.push({
      variantId,
      quantity,
      unitPrice: v.price,
      weightGrams: v.weightGrams,
      freeDelivery: v.product.freeDelivery,
      productId: v.product.id,
      productName: v.product.name,
      label: v.label,
      sku: v.sku,
      isCombo: v.product.isCombo,
    });
  }
  return lines;
}

// ───────────────────────────── place order ─────────────────────────────

export type PlaceOrderInput = {
  idempotencyKey: string;
  name: string;
  phone: string;
  email?: string | null;
  districtId: number;
  thanaId?: number | null;
  addressLine: string;
  note?: string | null;
  couponCode?: string | null;
  items: { variantId: number; quantity: number }[];
  ip?: string | null;
  userAgent?: string | null;
  elapsedMs?: number | null;
  source?: "web" | "admin" | "abandoned" | "landing";
  landingPageId?: number | null;
  staffId?: number | null;
  abandonedToken?: string | null;
  /** admin-entered phone orders skip the customer-side fraud limits */
  trusted?: boolean;
};

export async function placeOrder(input: PlaceOrderInput) {
  const existing = await db.order.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  if (existing) return { order: existing, duplicate: true };

  const phone = normalizePhone(input.phone);
  if (!phone) throw new CheckoutError("PHONE", "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)");
  const name = input.name.trim();
  const addressLine = input.addressLine.trim();
  if (name.length < 2 || name.length > 80) throw new CheckoutError("INVALID", "আপনার নাম লিখুন");
  if (addressLine.length < 6 || addressLine.length > 300) throw new CheckoutError("INVALID", "পূর্ণ ঠিকানা লিখুন");

  const settings = await getSettings();
  const place = await resolveZone(input.districtId, input.thanaId);
  if (!place) throw new CheckoutError("LOCATION", "জেলা নির্বাচন করুন");

  // fraud guard
  const customer = await db.customer.findUnique({ where: { phone } });
  const riskFlags: string[] = [];
  if (!input.trusted) {
    const blocked = await db.blockEntry.findFirst({
      where: { OR: [{ type: "PHONE", value: phone }, ...(input.ip ? [{ type: "IP", value: input.ip }] : [])] },
    });
    if (blocked || customer?.isBlocked) {
      throw new CheckoutError("BLOCKED", "এই নম্বর থেকে অনলাইনে অর্ডার নেওয়া যাচ্ছে না। অনুগ্রহ করে আমাদের হটলাইনে ফোন করুন।");
    }
    const since = new Date(Date.now() - 24 * 3600 * 1000);
    const recent = await db.order.count({ where: { customerPhone: phone, createdAt: { gte: since }, status: { not: "CANCELLED" } } });
    if (settings.maxOrdersPerPhone24h > 0 && recent >= settings.maxOrdersPerPhone24h) {
      throw new CheckoutError("TOO_MANY", "আজ এই নম্বর থেকে অনেকগুলো অর্ডার হয়েছে। নতুন অর্ডারের জন্য আমাদের ফোন করুন।");
    }
    if (recent > 0) riskFlags.push("REPEAT_24H");
    if (input.elapsedMs != null && input.elapsedMs < 12000) riskFlags.push("FAST_CHECKOUT");
  }
  if (!customer) riskFlags.push("NEW_CUSTOMER");
  else {
    const bad = await db.order.count({ where: { customerId: customer.id, status: { in: ["CANCELLED", "RETURNED"] } } });
    if (bad >= 2) riskFlags.push("PAST_CANCELS");
  }

  const lines = await loadCartLines(input.items);
  const { coupon, error: couponError } = await findCoupon(input.couponCode, phone);
  if (input.couponCode && couponError) throw new CheckoutError("COUPON", couponError);

  const priced = priceCart({
    lines,
    zone: place.zone,
    coupon: coupon ? toPricingCoupon(coupon) : null,
    freeDeliveryThreshold: settings.freeDeliveryThreshold,
  });
  if (priced.couponError) throw new CheckoutError("COUPON", "এই কুপনের জন্য আরও কিছু কিনতে হবে");
  if (settings.minOrderAmount > 0 && priced.subtotal < settings.minOrderAmount) {
    throw new CheckoutError("MIN_ORDER", `কমপক্ষে ${taka(settings.minOrderAmount)} টাকার অর্ডার করুন`);
  }
  if (settings.highValueThreshold > 0 && priced.total >= settings.highValueThreshold) riskFlags.push("HIGH_VALUE");

  let order;
  try {
    order = await db.$transaction(async (tx) => {
      const number = await nextOrderNumber(tx);
      const cust = await tx.customer.upsert({
        where: { phone },
        create: { phone, name, email: input.email || null },
        update: { name, ...(input.email ? { email: input.email } : {}) },
      });
      const created = await tx.order.create({
        data: {
          number,
          customerId: cust.id,
          customerName: name,
          customerPhone: phone,
          customerEmail: input.email || null,
          districtId: place.district.id,
          districtName: place.district.name,
          thanaId: place.thana?.id ?? null,
          thanaName: place.thana?.name ?? null,
          addressLine,
          zoneId: place.zone.id,
          zoneName: place.zone.name,
          subtotal: priced.subtotal,
          discount: priced.discount,
          deliveryFee: priced.deliveryFee,
          total: priced.total,
          codAmount: priced.total,
          weightGrams: priced.weightGrams,
          couponId: coupon?.id ?? null,
          couponCode: coupon?.code ?? null,
          note: input.note?.trim() || null,
          source: input.source ?? "web",
          landingPageId: input.landingPageId ?? null,
          riskFlags,
          ip: input.ip ?? null,
          userAgent: input.userAgent?.slice(0, 300) ?? null,
          idempotencyKey: input.idempotencyKey,
          items: {
            create: lines.map((l) => ({
              variantId: l.variantId,
              productId: l.productId,
              productName: l.productName,
              variantLabel: l.label,
              sku: l.sku,
              unitPrice: l.unitPrice,
              quantity: l.quantity,
              lineTotal: l.unitPrice * l.quantity,
              isCombo: l.isCombo,
            })),
          },
          events: {
            create: {
              type: "STATUS",
              toStatus: "PENDING",
              message: input.source === "admin" ? "Order created by staff" : input.source === "landing" ? "Order placed on a landing page" : "Order placed on the website",
              staffId: input.staffId ?? null,
            },
          },
        },
      });
      const need = await expandLines(tx, lines);
      await reserveStock(tx, need, { orderId: created.id, staffId: input.staffId });
      if (coupon) await tx.coupon.update({ where: { id: coupon.id }, data: { usedCount: { increment: 1 } } });
      if (input.abandonedToken) {
        await tx.abandonedCheckout.updateMany({
          where: { token: input.abandonedToken },
          data: { status: "CONVERTED", convertedOrderId: created.id },
        });
      }
      await tx.abandonedCheckout.updateMany({
        where: { phone, status: { in: ["OPEN", "CALLED"] } },
        data: { status: "CONVERTED", convertedOrderId: created.id },
      });
      return created;
    });
  } catch (e) {
    if (e instanceof OutOfStockError) {
      const v = await db.variant.findUnique({ where: { id: e.variantId }, include: { product: true } });
      throw new CheckoutError(
        "OUT_OF_STOCK",
        e.available > 0
          ? `${v?.product.name ?? "একটি পণ্য"} (${v?.label ?? ""}) আর মাত্র ${e.available}টি আছে`
          : `${v?.product.name ?? "একটি পণ্য"} (${v?.label ?? ""}) এই মুহূর্তে স্টকে নেই`,
        { variantId: e.variantId, available: e.available },
      );
    }
    // a double-submit that raced past the first check
    if (typeof e === "object" && e && "code" in e && (e as { code: string }).code === "P2002") {
      const dup = await db.order.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
      if (dup) return { order: dup, duplicate: true };
    }
    throw e;
  }

  if (settings.sms.orderPlaced) {
    void sendSms(phone, smsText.placed(order.number, taka(order.total)), "ORDER_PLACED");
  }
  return { order, duplicate: false };
}

// ───────────────────────────── status changes ─────────────────────────────

export type TransitionOptions = {
  staffId?: number | null;
  note?: string | null;
  cancelReason?: string | null;
  /** for RETURNED: put items back on the shelf (default true) */
  restock?: boolean;
  /** for PARTIAL_DELIVERED: orderItemId -> quantity the customer kept */
  deliveredQty?: Record<number, number>;
  source?: "staff" | "courier";
  skipSms?: boolean;
};

async function lockOrder(tx: Tx, id: number) {
  await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${id} FOR UPDATE`;
  return tx.order.findUniqueOrThrow({ where: { id }, include: { items: true } });
}

export async function transitionOrder(orderId: number, to: OrderStatus, opts: TransitionOptions = {}) {
  const result = await db.$transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    const from = order.status;
    if (from === to) return { order, changed: false };
    if (!canTransition(from, to)) {
      throw new OrderActionError(`Can't move an order from ${STATUS_LABEL_EN[from]} to ${STATUS_LABEL_EN[to]}.`);
    }
    const ctx = { orderId, staffId: opts.staffId };
    const lines = order.items.map((i) => ({ variantId: i.variantId, quantity: i.quantity }));
    const data: Record<string, unknown> = { status: to };
    const now = new Date();

    if (to === "CANCELLED") {
      if (!PRE_SHIP.includes(from)) throw new OrderActionError("Only orders that haven't shipped can be cancelled.");
      await releaseStock(tx, await expandLines(tx, lines), ctx);
      if (order.couponId) await tx.coupon.update({ where: { id: order.couponId }, data: { usedCount: { decrement: 1 } } });
      data.cancelledAt = now;
      data.cancelReason = opts.cancelReason ?? null;
    }
    if (to === "CONFIRMED" && !order.confirmedAt) data.confirmedAt = now;
    if (to === "PACKED") data.packedAt = now;
    if (to === "SHIPPED") {
      await shipStock(tx, await expandLines(tx, lines), ctx);
      data.shippedAt = now;
      if (!order.confirmedAt) data.confirmedAt = now;
    }
    if (to === "DELIVERED") {
      data.deliveredAt = now;
      for (const i of order.items) {
        await tx.product.update({ where: { id: i.productId }, data: { soldCount: { increment: i.quantity } } });
      }
    }
    if (to === "PARTIAL_DELIVERED") {
      const kept = opts.deliveredQty ?? {};
      let anyKept = false;
      for (const i of order.items) {
        const q = Math.max(0, Math.min(i.quantity, Math.trunc(kept[i.id] ?? 0)));
        if (q > 0) anyKept = true;
        await tx.orderItem.update({ where: { id: i.id }, data: { deliveredQty: q } });
        if (q) await tx.product.update({ where: { id: i.productId }, data: { soldCount: { increment: q } } });
      }
      if (!anyKept) throw new OrderActionError("Enter how many of each item the customer kept.");
      data.deliveredAt = now;
    }
    if (to === "RETURNED") {
      if (opts.restock !== false) await restockReturn(tx, await expandLines(tx, lines), ctx);
      if (from === "DELIVERED" || order.deliveredAt) {
        for (const i of order.items) {
          await tx.product.update({ where: { id: i.productId }, data: { soldCount: { decrement: i.quantity } } });
        }
      }
      data.returnedAt = now;
    }

    const updated = await tx.order.update({ where: { id: orderId }, data });
    await tx.orderEvent.create({
      data: {
        orderId,
        type: "STATUS",
        fromStatus: from,
        toStatus: to,
        message:
          [opts.source === "courier" ? "Courier update" : null, opts.cancelReason, opts.note].filter(Boolean).join(" · ") ||
          `${STATUS_LABEL_EN[from]} → ${STATUS_LABEL_EN[to]}`,
        staffId: opts.staffId ?? null,
      },
    });
    await audit({ staffId: opts.staffId, action: `order.${to.toLowerCase()}`, entity: "Order", entityId: orderId, data: { from, to } }, tx);
    return { order: updated, changed: true };
  });

  if (result.changed && !opts.skipSms) {
    const s = await getSettings();
    const o = result.order;
    if (to === "CONFIRMED" && s.sms.orderConfirmed) void sendSms(o.customerPhone, smsText.confirmed(o.number), "ORDER_CONFIRMED");
    if (to === "DELIVERED" && s.sms.orderDelivered) void sendSms(o.customerPhone, smsText.delivered(o.number), "ORDER_DELIVERED");
  }
  return result.order;
}

/** After a partial delivery, the courier brings back what the customer didn't keep. */
export async function receivePartialReturn(orderId: number, staffId?: number | null) {
  return db.$transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (order.status !== "PARTIAL_DELIVERED") throw new OrderActionError("This order isn't a partial delivery.");
    if (order.returnedAt) throw new OrderActionError("The returned items were already received.");
    const back = order.items
      .map((i) => ({ variantId: i.variantId, quantity: i.quantity - (i.deliveredQty ?? 0) }))
      .filter((l) => l.quantity > 0);
    await restockReturn(tx, await expandLines(tx, back), { orderId, staffId });
    await tx.order.update({ where: { id: orderId }, data: { returnedAt: new Date() } });
    await tx.orderEvent.create({ data: { orderId, type: "STATUS", message: "Returned items received and restocked", staffId: staffId ?? null } });
  });
}

// ───────────────────────────── edits before shipping ─────────────────────────────

export type EditOrderInput = {
  items?: { variantId: number; quantity: number }[];
  customerName?: string;
  customerPhone?: string;
  districtId?: number;
  thanaId?: number | null;
  addressLine?: string;
  note?: string | null;
  /** override the calculated delivery fee (paisa); null = back to the zone fee, undefined = keep */
  deliveryFee?: number | null;
  /** manual discount on top of the coupon (paisa); undefined = keep the current one */
  extraDiscount?: number | null;
};

export async function editOrder(orderId: number, input: EditOrderInput, staffId?: number | null) {
  const current = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true, coupon: true } });
  if (!PRE_SHIP.includes(current.status)) throw new OrderActionError("Orders can only be edited before they ship.");

  const items = input.items ?? current.items.map((i) => ({ variantId: i.variantId, quantity: i.quantity }));
  if (!items.length) throw new OrderActionError("An order needs at least one item. Cancel it instead.");
  // keep the price the customer was quoted for items already on the order
  const keptPrice = new Map(current.items.map((i) => [i.variantId, i.unitPrice]));
  let lines;
  try {
    lines = (await loadCartLines(items)).map((l) => ({ ...l, unitPrice: keptPrice.get(l.variantId) ?? l.unitPrice }));
  } catch (e) {
    if (e instanceof CheckoutError) throw new OrderActionError("One of the products is inactive or the quantity is invalid.");
    throw e;
  }

  const districtId = input.districtId ?? current.districtId;
  const thanaId = input.thanaId !== undefined ? input.thanaId : current.thanaId;
  const place = await resolveZone(districtId, thanaId);
  if (!place) throw new OrderActionError("Unknown district.");
  const settings = await getSettings();
  const priced = priceCart({
    lines,
    zone: place.zone,
    coupon: current.coupon ? toPricingCoupon(current.coupon) : null,
    freeDeliveryThreshold: settings.freeDeliveryThreshold,
  });
  // undefined keeps the previous staff adjustment, null clears it
  const feeOverride = input.deliveryFee !== undefined ? (input.deliveryFee == null ? null : Math.max(0, input.deliveryFee)) : current.feeOverride;
  const manualDiscount = input.extraDiscount !== undefined ? Math.max(0, input.extraDiscount ?? 0) : current.manualDiscount;
  const deliveryFee = feeOverride ?? priced.deliveryFee;
  const discount = Math.min(priced.subtotal, priced.discount + manualDiscount);
  const total = priced.subtotal - discount + deliveryFee;
  const phone = input.customerPhone ? normalizePhone(input.customerPhone) : current.customerPhone;
  if (!phone) throw new OrderActionError("Invalid phone number.");

  return db.$transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (!PRE_SHIP.includes(order.status)) throw new OrderActionError("Orders can only be edited before they ship.");
    const before = await expandLines(tx, order.items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })));
    const after = await expandLines(tx, lines);
    const { release, reserve } = diffNeeds(before, after);
    await releaseStock(tx, release, { orderId, staffId, note: "order edited" });
    try {
      await reserveStock(tx, reserve, { orderId, staffId, note: "order edited" });
    } catch (e) {
      if (e instanceof OutOfStockError) throw new OrderActionError(`Not enough stock: only ${e.available} available for one item.`);
      throw e;
    }
    await tx.orderItem.deleteMany({ where: { orderId } });
    await tx.orderItem.createMany({
      data: lines.map((l) => ({
        orderId,
        variantId: l.variantId,
        productId: l.productId,
        productName: l.productName,
        variantLabel: l.label,
        sku: l.sku,
        unitPrice: l.unitPrice,
        quantity: l.quantity,
        lineTotal: l.unitPrice * l.quantity,
        isCombo: l.isCombo,
      })),
    });
    const updated = await tx.order.update({
      where: { id: orderId },
      data: {
        customerName: input.customerName?.trim() || order.customerName,
        customerPhone: phone,
        districtId: place.district.id,
        districtName: place.district.name,
        thanaId: place.thana?.id ?? null,
        thanaName: place.thana?.name ?? null,
        addressLine: input.addressLine?.trim() || order.addressLine,
        zoneId: place.zone.id,
        zoneName: place.zone.name,
        note: input.note !== undefined ? input.note : order.note,
        subtotal: priced.subtotal,
        discount,
        deliveryFee,
        feeOverride,
        manualDiscount,
        total,
        codAmount: total,
        weightGrams: priced.weightGrams,
      },
    });
    await tx.orderEvent.create({ data: { orderId, type: "EDIT", message: "Order details edited", staffId: staffId ?? null } });
    await audit({ staffId, action: "order.edit", entity: "Order", entityId: orderId, data: input }, tx);
    return updated;
  });
}

export async function addOrderNote(orderId: number, message: string, staffId?: number | null) {
  const text = message.trim();
  if (!text) return;
  await db.orderEvent.create({ data: { orderId, type: "NOTE", message: text.slice(0, 1000), staffId: staffId ?? null } });
}

/** Phone history for the confirm call: how this number has behaved before. */
export async function customerHistory(phone: string) {
  const grouped = await db.order.groupBy({ by: ["status"], where: { customerPhone: phone }, _count: true });
  const count = (s: OrderStatus[]) => grouped.filter((g) => s.includes(g.status)).reduce((n, g) => n + g._count, 0);
  const total = grouped.reduce((n, g) => n + g._count, 0);
  const delivered = count(["DELIVERED", "PARTIAL_DELIVERED"]);
  const failed = count(["CANCELLED", "RETURNED"]);
  const finished = delivered + failed;
  return { total, delivered, failed, successRate: finished ? Math.round((delivered / finished) * 100) : null };
}
