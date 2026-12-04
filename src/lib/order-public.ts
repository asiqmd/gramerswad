/** What a customer may see about their own order (thank-you, tracking, account pages). */
import type { OrderStatus } from "@/generated/prisma/enums";
import { db } from "./db";
import { courier } from "./courier";

export async function publicOrder(where: { number: string; phone?: string }) {
  const o = await db.order.findUnique({
    where: { number: where.number },
    include: {
      items: { orderBy: { id: "asc" }, include: { variant: { select: { product: { select: { slug: true, images: { orderBy: { sortOrder: "asc" }, take: 1 } } } } } } },
      events: { where: { type: "STATUS" }, orderBy: { createdAt: "asc" }, select: { toStatus: true, createdAt: true } },
      shipment: { select: { trackingCode: true, provider: true } },
    },
  });
  if (!o) return null;
  if (where.phone && o.customerPhone !== where.phone) return null;
  const reached: Partial<Record<OrderStatus, string>> = {};
  for (const e of o.events) if (e.toStatus && !reached[e.toStatus]) reached[e.toStatus] = e.createdAt.toISOString();
  return {
    number: o.number,
    status: o.status,
    createdAt: o.createdAt.toISOString(),
    customerName: o.customerName,
    customerPhone: o.customerPhone,
    address: [o.addressLine, o.thanaName, o.districtName].filter(Boolean).join(", "),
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

export type PublicOrder = NonNullable<Awaited<ReturnType<typeof publicOrder>>>;
