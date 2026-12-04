/** What a customer may see about their own order (thank-you, tracking, account pages). */
import type { OrderStatus } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { courier } from "./courier";

const INCLUDE = {
  items: { orderBy: { id: "asc" }, include: { variant: { select: { product: { select: { slug: true, images: { orderBy: { sortOrder: "asc" }, take: 1 } } } } } } },
  events: { where: { type: "STATUS" }, orderBy: { createdAt: "asc" }, select: { toStatus: true, createdAt: true } },
  shipment: { select: { trackingCode: true, provider: true } },
} satisfies Prisma.OrderInclude;

type FullOrder = Prisma.OrderGetPayload<{ include: typeof INCLUDE }>;

export async function publicOrder(where: { number: string; phone?: string }) {
  const o = await db.order.findUnique({ where: { number: where.number }, include: INCLUDE });
  if (!o) return null;
  if (where.phone && o.customerPhone !== where.phone) return null;
  return toPublic(o);
}

/** A phone number's orders, newest first. */
export async function publicOrdersByPhone(phone: string, take = 20) {
  const [count, rows] = await Promise.all([
    db.order.count({ where: { customerPhone: phone } }),
    db.order.findMany({ where: { customerPhone: phone }, orderBy: { createdAt: "desc" }, take, include: INCLUDE }),
  ]);
  return { count, orders: rows.map(toPublic) };
}

function toPublic(o: FullOrder) {
  const reached: Partial<Record<OrderStatus, string>> = {};
  for (const e of o.events) if (e.toStatus && !reached[e.toStatus]) reached[e.toStatus] = e.createdAt.toISOString();
  return {
    number: o.number,
    status: o.status,
    createdAt: o.createdAt.toISOString(),
    customerName: o.customerName,
    customerPhone: o.customerPhone,
    address: [o.addressLine, o.thanaName, o.districtName].filter(Boolean).join(", "),
    area: [o.thanaName, o.districtName].filter(Boolean).join(", "),
    zoneName: o.zoneName,
    subtotal: o.subtotal,
    discount: o.discount,
    deliveryFee: o.deliveryFee,
    total: o.total,
    couponCode: o.couponCode,
    note: o.note,
    reached,
    tracking: o.shipment?.trackingCode
      ? { code: o.shipment.trackingCode, url: o.shipment.provider === "steadfast" ? courier().trackingUrl(o.shipment.trackingCode) : null }
      : null,
    items: o.items.map((i) => ({
      id: i.id,
      variantId: i.variantId,
      name: i.productName,
      label: i.variantLabel,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      lineTotal: i.lineTotal,
      slug: i.variant.product.slug,
      image: i.variant.product.images[0]?.url ?? null,
    })),
  };
}

export type PublicOrder = ReturnType<typeof toPublic>;

/**
 * For lookups by order number or phone alone (no login): anyone who knows either could ask,
 * so hide who the customer is and where they live. Status, items, totals and tracking stay.
 */
export function maskOrder(o: PublicOrder): PublicOrder {
  const first = [...o.customerName.trim()][0] ?? "";
  return {
    ...o,
    customerName: first ? `${first}***` : "",
    customerPhone: o.customerPhone.slice(0, 3) + "*****" + o.customerPhone.slice(-3),
    address: o.area,
    note: null,
  };
}
