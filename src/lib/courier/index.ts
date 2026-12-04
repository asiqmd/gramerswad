/**
 * Courier booking and status sync. Provider is chosen by COURIER_PROVIDER (steadfast | mock).
 * Booking a parcel moves the order to SHIPPED (stock leaves the shelf). Courier status updates
 * (webhook or the periodic sync) move it to DELIVERED or RETURNING; partial deliveries are left
 * for staff, who record what the customer kept.
 */
import type { OrderStatus } from "@/generated/prisma/enums";
import { db } from "../db";
import { getSettings } from "../settings";
import { sendSms, smsText } from "../sms";
import { transitionOrder, OrderActionError } from "../order-service";
import { canTransition } from "../order-status";
import { steadfast } from "./steadfast";
import { mockCourier } from "./mock";
import { CourierError, type BookingInput, type CourierProvider } from "./types";

export { CourierError };

export function courier(): CourierProvider {
  return process.env.COURIER_PROVIDER === "steadfast" ? steadfast : mockCourier;
}

/** What a courier's raw status means for our order. null = just record it. */
export function courierTarget(raw: string): OrderStatus | null {
  const s = raw.trim().toLowerCase();
  if (s === "delivered") return "DELIVERED";
  if (s === "cancelled") return "RETURNING";
  return null;
}

export const COURIER_STATUS_LABEL: Record<string, string> = {
  pending: "Pending pickup",
  in_review: "In review",
  hold: "On hold at courier",
  delivered: "Delivered",
  partial_delivered: "Partly delivered",
  cancelled: "Cancelled (returning)",
  delivered_approval_pending: "Delivered, awaiting approval",
  partial_delivered_approval_pending: "Partial, awaiting approval",
  cancelled_approval_pending: "Cancelled, awaiting approval",
  unknown: "Unknown",
  unknown_approval_pending: "Unknown, awaiting approval",
};

function bookingInput(o: {
  number: string;
  customerName: string;
  customerPhone: string;
  addressLine: string;
  thanaName: string | null;
  districtName: string;
  codAmount: number;
  note: string | null;
  weightGrams: number;
}): BookingInput {
  return {
    invoice: o.number,
    recipientName: o.customerName,
    recipientPhone: o.customerPhone,
    recipientAddress: [o.addressLine, o.thanaName, o.districtName].filter(Boolean).join(", "),
    codAmount: Math.round(o.codAmount / 100),
    note: o.note,
    weightKg: Math.max(0.5, o.weightGrams / 1000),
  };
}

async function afterBooked(orderId: number, r: { consignmentId: string; trackingCode: string; rawStatus: string; payload: unknown }, provider: string, staffId?: number | null) {
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  await db.courierShipment.upsert({
    where: { orderId },
    create: {
      orderId,
      provider,
      consignmentId: r.consignmentId,
      trackingCode: r.trackingCode,
      rawStatus: r.rawStatus,
      codAmount: order.codAmount,
      lastSyncedAt: new Date(),
      payload: JSON.parse(JSON.stringify(r.payload ?? null)),
    },
    update: {
      provider,
      consignmentId: r.consignmentId,
      trackingCode: r.trackingCode,
      rawStatus: r.rawStatus,
      codAmount: order.codAmount,
      lastSyncedAt: new Date(),
      payload: JSON.parse(JSON.stringify(r.payload ?? null)),
    },
  });
  await db.orderEvent.create({
    data: { orderId, type: "COURIER", message: `Booked with ${provider}: consignment ${r.consignmentId}, tracking ${r.trackingCode}`, staffId: staffId ?? null },
  });
  await transitionOrder(orderId, "SHIPPED", { staffId, note: `Handed to ${provider}`, skipSms: true });
  const s = await getSettings();
  if (s.sms.orderShipped) void sendSms(order.customerPhone, smsText.shipped(order.number, r.trackingCode), "ORDER_SHIPPED");
}

async function bookable(orderId: number) {
  const order = await db.order.findUnique({ where: { id: orderId }, include: { shipment: true } });
  if (!order) throw new OrderActionError("Order not found.");
  if (order.shipment?.consignmentId) throw new OrderActionError(`${order.number} is already booked (${order.shipment.consignmentId}).`);
  if (!["CONFIRMED", "PACKED"].includes(order.status)) {
    throw new OrderActionError(`${order.number}: confirm the order before booking the courier.`);
  }
  return order;
}

export async function bookOrder(orderId: number, staffId?: number | null) {
  const order = await bookable(orderId);
  const provider = courier();
  const r = await provider.book(bookingInput(order));
  await afterBooked(orderId, r, provider.name, staffId);
  return r;
}

export async function bookOrders(orderIds: number[], staffId?: number | null) {
  const results: { orderId: number; number?: string; ok: boolean; message: string }[] = [];
  const ready: Awaited<ReturnType<typeof bookable>>[] = [];
  for (const id of orderIds) {
    try {
      ready.push(await bookable(id));
    } catch (e) {
      results.push({ orderId: id, ok: false, message: (e as Error).message });
    }
  }
  const provider = courier();
  for (let i = 0; i < ready.length; i += 500) {
    const chunk = ready.slice(i, i + 500);
    let booked;
    try {
      booked = provider.bookMany
        ? await provider.bookMany(chunk.map(bookingInput))
        : await Promise.all(chunk.map((o) => provider.book(bookingInput(o)).catch((e) => ({ error: String(e.message ?? e), invoice: o.number }))));
    } catch (e) {
      for (const o of chunk) results.push({ orderId: o.id, number: o.number, ok: false, message: (e as Error).message });
      continue;
    }
    for (let j = 0; j < chunk.length; j++) {
      const o = chunk[j];
      const r = booked[j];
      if ("error" in r) {
        results.push({ orderId: o.id, number: o.number, ok: false, message: r.error });
        continue;
      }
      try {
        await afterBooked(o.id, r, provider.name, staffId);
        results.push({ orderId: o.id, number: o.number, ok: true, message: r.trackingCode });
      } catch (e) {
        results.push({ orderId: o.id, number: o.number, ok: false, message: (e as Error).message });
      }
    }
  }
  return results;
}

/** Record a courier status and move the order on when the status says so. */
export async function applyCourierStatus(
  orderId: number,
  raw: string,
  extra: { codCollected?: number | null; courierFee?: number | null; message?: string | null } = {},
) {
  const shipment = await db.courierShipment.findUnique({ where: { orderId }, include: { order: true } });
  if (!shipment) return { changed: false };
  const rawStatus = raw.trim().toLowerCase();
  const changedRaw = shipment.rawStatus !== rawStatus;
  await db.courierShipment.update({
    where: { orderId },
    data: {
      rawStatus,
      lastSyncedAt: new Date(),
      ...(extra.codCollected != null ? { codCollected: extra.codCollected } : {}),
      ...(extra.courierFee != null ? { courierFee: extra.courierFee } : {}),
    },
  });
  if (changedRaw) {
    await db.orderEvent.create({
      data: {
        orderId,
        type: "COURIER",
        message: `Courier status: ${COURIER_STATUS_LABEL[rawStatus] ?? rawStatus}${extra.message ? ` · ${extra.message}` : ""}`,
      },
    });
  }
  const target = courierTarget(rawStatus);
  if (target && canTransition(shipment.order.status, target)) {
    await transitionOrder(orderId, target, { source: "courier" });
    return { changed: true, to: target };
  }
  return { changed: changedRaw };
}

export async function syncShipment(orderId: number) {
  const s = await db.courierShipment.findUnique({ where: { orderId } });
  if (!s?.consignmentId) throw new OrderActionError("This order has no courier booking.");
  const raw = await courier().status(s.consignmentId);
  return applyCourierStatus(orderId, raw);
}

/** Called by the cron route every ~30 minutes. */
export async function syncOpenShipments(limit = 150) {
  const stale = new Date(Date.now() - 25 * 60 * 1000);
  const open = await db.courierShipment.findMany({
    where: {
      consignmentId: { not: null },
      order: { status: { in: ["SHIPPED", "RETURNING"] } },
      OR: [{ lastSyncedAt: null }, { lastSyncedAt: { lt: stale } }],
    },
    orderBy: { lastSyncedAt: "asc" },
    take: limit,
  });
  let updated = 0;
  let failed = 0;
  for (const s of open) {
    try {
      const r = await syncShipment(s.orderId);
      if (r.changed) updated++;
    } catch {
      failed++;
    }
  }
  return { checked: open.length, updated, failed };
}

/** Steadfast webhook body (delivery_status / tracking_update). */
export async function handleCourierWebhook(body: Record<string, unknown>) {
  const cid = body.consignment_id != null ? String(body.consignment_id) : null;
  const invoice = typeof body.invoice === "string" ? body.invoice : null;
  const shipment = await db.courierShipment.findFirst({
    where: { OR: [...(cid ? [{ consignmentId: cid }] : []), ...(invoice ? [{ order: { number: invoice } }] : [])] },
  });
  if (!shipment) return { ok: false, reason: "unknown consignment" };
  const status = typeof body.status === "string" ? body.status : null;
  const message = typeof body.tracking_message === "string" ? body.tracking_message : null;
  if (!status) {
    if (message) await db.orderEvent.create({ data: { orderId: shipment.orderId, type: "COURIER", message: `Courier: ${message}` } });
    return { ok: true };
  }
  const toPaisa = (v: unknown) => (typeof v === "number" || (typeof v === "string" && v !== "") ? Math.round(Number(v) * 100) : null);
  const isDelivered = status.toLowerCase().startsWith("delivered") || status.toLowerCase().startsWith("partial");
  await applyCourierStatus(shipment.orderId, status.replace(/\s+/g, "_"), {
    codCollected: isDelivered ? toPaisa(body.cod_amount) : null,
    courierFee: toPaisa(body.delivery_charge),
    message,
  });
  return { ok: true };
}
