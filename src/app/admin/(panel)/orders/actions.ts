"use server";

import { z } from "zod";
import { revalidateTag } from "next/cache";
import { requireStaff } from "@/lib/session";
import { db } from "@/lib/db";
import { run, str, UserError, type ActionResult } from "@/lib/admin/action";
import {
  addOrderNote,
  editOrder,
  findCoupon,
  loadCartLines,
  placeOrder,
  receivePartialReturn,
  resolveZone,
  transitionOrder,
  CheckoutError,
} from "@/lib/order-service";
import { bookOrder, bookOrders, courier, syncShipment } from "@/lib/courier";
import { canTransition, STATUS_LABEL_EN } from "@/lib/order-status";
import { OrderStatus } from "@/generated/prisma/enums";
import { normalizePhone } from "@/lib/phone";
import { priceCart } from "@/lib/pricing";
import { getSettings } from "@/lib/settings";
import { availableQty } from "@/lib/inventory";
import { audit } from "@/lib/audit";
import { CATALOG_TAG } from "@/lib/catalog";

const stockChanged = () => revalidateTag(CATALOG_TAG, "max");

// ───────── status ─────────

export async function transitionAction(orderId: number, to: OrderStatus, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff();
    const deliveredQty: Record<number, number> = {};
    for (const [k, v] of fd.entries()) {
      if (k.startsWith("kept_")) deliveredQty[Number(k.slice(5))] = Number(v) || 0;
    }
    const reason = str(fd, "reason");
    const order = await transitionOrder(orderId, to, {
      staffId: staff.id,
      note: str(fd, "note") || null,
      cancelReason: to === "CANCELLED" ? reason || "Cancelled by staff" : null,
      restock: to === "RETURNED" ? fd.get("restock") !== "off" && fd.get("restock") !== null : undefined,
      deliveredQty: to === "PARTIAL_DELIVERED" ? deliveredQty : undefined,
    });
    if (["CANCELLED", "SHIPPED", "RETURNED"].includes(to)) stockChanged();
    return `${order.number} → ${STATUS_LABEL_EN[to]}`;
  });
}

const Ids = z.array(z.number().int().positive()).min(1).max(500);

export async function bulkTransitionAction(ids: number[], to: OrderStatus, reason?: string): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff();
    const list = Ids.parse(ids);
    const orders = await db.order.findMany({ where: { id: { in: list } }, select: { id: true, number: true, status: true } });
    let done = 0;
    const failed: string[] = [];
    for (const o of orders) {
      if (o.status === to) continue;
      if (!canTransition(o.status, to)) {
        failed.push(`${o.number} (${STATUS_LABEL_EN[o.status]})`);
        continue;
      }
      try {
        await transitionOrder(o.id, to, { staffId: staff.id, cancelReason: to === "CANCELLED" ? reason || "Cancelled by staff" : null });
        done++;
      } catch (e) {
        failed.push(`${o.number}: ${(e as Error).message}`);
      }
    }
    if (to === "CANCELLED") stockChanged();
    if (!done && failed.length) throw new UserError(`Nothing changed. Skipped: ${failed.slice(0, 5).join(", ")}`);
    return `${done} order${done === 1 ? "" : "s"} marked ${STATUS_LABEL_EN[to]}.` + (failed.length ? `\nSkipped ${failed.length}: ${failed.slice(0, 4).join(", ")}${failed.length > 4 ? "…" : ""}` : "");
  });
}

export async function bulkBookAction(ids: number[]): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff();
    const results = await bookOrders(Ids.parse(ids), staff.id);
    stockChanged();
    const ok = results.filter((r) => r.ok).length;
    const bad = results.filter((r) => !r.ok);
    if (!ok && bad.length) throw new UserError(`No parcels booked.\n${bad.slice(0, 4).map((b) => b.message).join("\n")}`);
    return `${ok} parcel${ok === 1 ? "" : "s"} booked with the courier.` + (bad.length ? `\n${bad.length} failed: ${bad.slice(0, 3).map((b) => b.message).join("; ")}` : "");
  });
}

// ───────── courier ─────────

export async function bookCourierAction(orderId: number): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff();
    const r = await bookOrder(orderId, staff.id);
    stockChanged();
    return `Booked. Tracking code ${r.trackingCode}.`;
  });
}

export async function syncCourierAction(orderId: number): Promise<ActionResult> {
  return run(async () => {
    await requireStaff();
    const r = await syncShipment(orderId);
    return r.changed ? "Courier status updated." : "No change from the courier.";
  });
}

export async function fraudCheckAction(phone: string): Promise<ActionResult<{ total: number; delivered: number; cancelled: number }>> {
  return run(
    async () => {
      await requireStaff();
      const p = courier();
      if (!p.fraudCheck) throw new UserError("This courier doesn't offer a delivery-history check.");
      const r = await p.fraudCheck(phone);
      if (!r) throw new UserError("The courier returned no history for this number.");
      return { message: `Courier history: ${r.delivered}/${r.total} delivered`, data: { total: r.total, delivered: r.delivered, cancelled: r.cancelled } };
    },
    { refresh: false },
  );
}

export async function receiveReturnAction(orderId: number): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff();
    await receivePartialReturn(orderId, staff.id);
    stockChanged();
    return "Returned items received and put back in stock.";
  });
}

// ───────── notes ─────────

export async function addNoteAction(orderId: number, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff();
    const text = str(fd, "message");
    if (!text) throw new UserError("Write a note first.", { message: "Required" });
    await addOrderNote(orderId, text, staff.id);
    return "Note added.";
  });
}

export async function blockPhoneAction(phone: string, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff(["OWNER", "MANAGER"]);
    const reason = str(fd, "reason") || "Blocked from an order";
    await db.$transaction([
      db.blockEntry.upsert({ where: { type_value: { type: "PHONE", value: phone } }, create: { type: "PHONE", value: phone, reason }, update: { reason } }),
      db.customer.updateMany({ where: { phone }, data: { isBlocked: true, blockReason: reason } }),
    ]);
    await audit({ staffId: staff.id, action: "customer.block", entity: "Customer", entityId: phone, data: { reason } });
    return `${phone} is blocked from placing COD orders online.`;
  });
}

// ───────── edit ─────────

const Line = z.object({ variantId: z.number().int().positive(), quantity: z.number().int().min(1).max(50) });
const EditSchema = z.object({
  items: z.array(Line).min(1, "Add at least one item"),
  customerName: z.string().trim().min(2, "Enter the name").max(80),
  customerPhone: z.string().trim().min(1),
  districtId: z.number().int().positive("Pick a district"),
  thanaId: z.number().int().positive().nullable(),
  addressLine: z.string().trim().min(6, "Enter the full address").max(300),
  note: z.string().trim().max(300).nullable(),
  deliveryFee: z.number().int().min(0).nullable(),
  extraDiscount: z.number().int().min(0).nullable(),
});
export type EditPayload = z.infer<typeof EditSchema>;

function zodErrors(e: z.ZodError) {
  const fe: Record<string, string> = {};
  for (const i of e.issues) fe[String(i.path[0] ?? "form")] ??= i.message;
  return fe;
}

export async function editOrderAction(orderId: number, payload: EditPayload): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff();
    const parsed = EditSchema.safeParse(payload);
    if (!parsed.success) throw new UserError("Check the highlighted fields.", zodErrors(parsed.error));
    const p = parsed.data;
    if (!normalizePhone(p.customerPhone)) throw new UserError("Invalid phone number.", { customerPhone: "Use 01XXXXXXXXX" });
    await editOrder(orderId, { ...p, deliveryFee: p.deliveryFee, extraDiscount: p.extraDiscount ?? 0 }, staff.id);
    stockChanged();
    return "Order updated.";
  });
}

// ───────── product picker ─────────

export type PickVariant = { variantId: number; productName: string; label: string; sku: string; price: number; available: number; image: string | null };

export async function searchVariantsAction(q: string): Promise<PickVariant[]> {
  await requireStaff();
  const term = q.trim();
  const variants = await db.variant.findMany({
    where: {
      isActive: true,
      product: { isActive: true },
      ...(term
        ? {
            OR: [
              { sku: { contains: term, mode: "insensitive" } },
              { label: { contains: term, mode: "insensitive" } },
              { product: { name: { contains: term, mode: "insensitive" } } },
              { product: { nameEn: { contains: term, mode: "insensitive" } } },
              { product: { slug: { contains: term.toLowerCase().replace(/\s+/g, "-") } } },
            ],
          }
        : {}),
    },
    include: {
      product: { select: { name: true, nameEn: true, images: { take: 1, orderBy: { sortOrder: "asc" } } } },
      comboItems: { include: { componentVariant: { select: { stockOnHand: true, stockReserved: true } } } },
    },
    orderBy: [{ product: { soldCount: "desc" } }, { sortOrder: "asc" }],
    take: 12,
  });
  return variants.map((v) => ({
    variantId: v.id,
    productName: v.product.nameEn ? `${v.product.name} · ${v.product.nameEn}` : v.product.name,
    label: v.label,
    sku: v.sku,
    price: v.price,
    available: availableQty(v, v.comboItems),
    image: v.product.images[0]?.url ?? null,
  }));
}

// ───────── new order (phone / abandoned) ─────────

export async function lookupCustomerAction(phoneRaw: string) {
  await requireStaff();
  const phone = normalizePhone(phoneRaw);
  if (!phone) return null;
  const [customer, last] = await Promise.all([
    db.customer.findUnique({ where: { phone }, select: { name: true, email: true, isBlocked: true, blockReason: true } }),
    db.order.findFirst({ where: { customerPhone: phone }, orderBy: { createdAt: "desc" }, select: { customerName: true, districtId: true, thanaId: true, addressLine: true } }),
  ]);
  const grouped = await db.order.groupBy({ by: ["status"], where: { customerPhone: phone }, _count: true });
  const n = (s: OrderStatus[]) => grouped.filter((g) => s.includes(g.status)).reduce((a, g) => a + g._count, 0);
  return {
    phone,
    name: customer?.name ?? last?.customerName ?? "",
    isBlocked: customer?.isBlocked ?? false,
    blockReason: customer?.blockReason ?? null,
    last,
    orders: grouped.reduce((a, g) => a + g._count, 0),
    delivered: n(["DELIVERED", "PARTIAL_DELIVERED"]),
    failed: n(["CANCELLED", "RETURNED"]),
  };
}

const NewOrderSchema = z.object({
  idempotencyKey: z.string().min(8).max(80),
  name: z.string().trim().min(2, "Enter the name").max(80),
  phone: z.string().trim().min(1, "Enter the phone"),
  districtId: z.number().int().positive("Pick a district"),
  thanaId: z.number().int().positive().nullable(),
  addressLine: z.string().trim().min(6, "Enter the full address").max(300),
  note: z.string().trim().max(300).nullable(),
  couponCode: z.string().trim().max(40).nullable(),
  items: z.array(Line).min(1, "Add at least one product"),
  abandonedToken: z.string().nullable(),
  confirmNow: z.boolean(),
});
export type NewOrderPayload = z.infer<typeof NewOrderSchema>;

export type AdminQuote = { subtotal: number; discount: number; deliveryFee: number; total: number; zoneName: string | null; couponError: string | null; lines: { variantId: number; available: number }[] };

export async function quoteAdminOrderAction(input: {
  items: { variantId: number; quantity: number }[];
  districtId: number | null;
  thanaId: number | null;
  couponCode: string | null;
  phone: string;
  /** editing an order: its coupon is already applied, so don't re-check usage limits */
  couponLocked?: boolean;
}): Promise<AdminQuote | null> {
  await requireStaff();
  if (!input.items.length) return null;
  try {
    const lines = await loadCartLines(input.items);
    const place = input.districtId ? await resolveZone(input.districtId, input.thanaId) : null;
    const settings = await getSettings();
    const { coupon, error } = input.couponLocked
      ? { coupon: input.couponCode ? await db.coupon.findUnique({ where: { code: input.couponCode } }) : null, error: null }
      : await findCoupon(input.couponCode, normalizePhone(input.phone));
    const priced = priceCart({
      lines,
      zone: place?.zone ?? null,
      coupon: coupon ? { code: coupon.code, type: coupon.type, value: coupon.value, minSubtotal: coupon.minSubtotal, maxDiscount: coupon.maxDiscount } : null,
      freeDeliveryThreshold: settings.freeDeliveryThreshold,
    });
    const variants = await db.variant.findMany({
      where: { id: { in: lines.map((l) => l.variantId) } },
      include: { comboItems: { include: { componentVariant: { select: { stockOnHand: true, stockReserved: true } } } } },
    });
    return {
      subtotal: priced.subtotal,
      discount: priced.discount,
      deliveryFee: place ? priced.deliveryFee : 0,
      total: place ? priced.total : priced.subtotal - priced.discount,
      zoneName: place?.zone.name ?? null,
      couponError: input.couponCode ? (error ? "Coupon not valid: " + error : priced.couponError ? "Order is below the coupon's minimum" : null) : null,
      lines: variants.map((v) => ({ variantId: v.id, available: availableQty(v, v.comboItems) })),
    };
  } catch {
    return null;
  }
}

export async function createOrderAction(payload: NewOrderPayload): Promise<ActionResult<{ number: string }>> {
  return run(async () => {
    const staff = await requireStaff();
    const parsed = NewOrderSchema.safeParse(payload);
    if (!parsed.success) throw new UserError("Check the highlighted fields.", zodErrors(parsed.error));
    const p = parsed.data;
    if (!normalizePhone(p.phone)) throw new UserError("Invalid phone number.", { phone: "Use 01XXXXXXXXX" });
    let result;
    try {
      result = await placeOrder({
        idempotencyKey: p.idempotencyKey,
        name: p.name,
        phone: p.phone,
        districtId: p.districtId,
        thanaId: p.thanaId,
        addressLine: p.addressLine,
        note: p.note,
        couponCode: p.couponCode || null,
        items: p.items,
        source: p.abandonedToken ? "abandoned" : "admin",
        staffId: staff.id,
        abandonedToken: p.abandonedToken,
        trusted: true,
      });
    } catch (e) {
      if (e instanceof CheckoutError) {
        const english: Record<string, string> = {
          OUT_OF_STOCK: "Not enough stock for one of the items.",
          UNAVAILABLE: "One of the products is inactive.",
          COUPON: "The coupon can't be used on this order.",
          MIN_ORDER: "The order is below the minimum order amount.",
          LOCATION: "Pick a district.",
          PHONE: "Invalid phone number.",
          INVALID: "Check the name, address and quantities.",
        };
        throw new UserError(`${english[e.code] ?? "Couldn't place the order."} (${e.message})`);
      }
      throw e;
    }
    if (p.confirmNow && result.order.status === "PENDING") {
      await transitionOrder(result.order.id, "CONFIRMED", { staffId: staff.id, note: "Confirmed on the phone" });
    }
    stockChanged();
    return { message: result.duplicate ? `Already created: ${result.order.number}` : `Order ${result.order.number} created.`, data: { number: result.order.number } };
  });
}

// ───────── abandoned checkouts ─────────

export async function abandonedStatusAction(id: number, status: "CALLED" | "DISMISSED" | "OPEN", fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff();
    const note = str(fd, "note");
    const row = await db.abandonedCheckout.findUnique({ where: { id } });
    if (!row) throw new UserError("Not found.");
    if (row.status === "CONVERTED") throw new UserError("This checkout already became an order.");
    await db.abandonedCheckout.update({
      where: { id },
      data: { status, ...(note ? { notes: [row.notes, `${new Date().toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })} ${staff.name}: ${note}`].filter(Boolean).join("\n") } : {}) },
    });
    return status === "CALLED" ? "Marked as called." : status === "DISMISSED" ? "Dismissed." : "Reopened.";
  });
}
