import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { saveSettings } from "@/lib/settings";
import { placeOrder, transitionOrder } from "@/lib/order-service";
import { bookOrder } from "@/lib/courier";
import { setMockStatus } from "@/lib/courier/mock";
import { POST as steadfastHook } from "@/app/api/courier/steadfast/route";
import { GET as courierSync } from "@/app/api/cron/courier-sync/route";
import { GET as health } from "@/app/api/health/route";

const HOOK = "hook-token-for-tests-0123456789";
const CRON = "cron-secret-for-tests-0123456789";
let districtId: number;
let variantId: number;
let seq = 0;

async function shippedOrder() {
  const { order } = await placeOrder({
    idempotencyKey: `api-${Date.now()}-${seq}`,
    name: "API Test",
    phone: `0181${String(1000000 + seq++).slice(-7)}`,
    districtId,
    addressLine: "House 9, Road 9, Test Area",
    items: [{ variantId, quantity: 1 }],
  });
  await transitionOrder(order.id, "CONFIRMED");
  await bookOrder(order.id);
  const s = await db.courierShipment.findUniqueOrThrow({ where: { orderId: order.id } });
  return { order, consignmentId: s.consignmentId! };
}

const hook = (body: unknown, token = HOOK) =>
  steadfastHook(
    new Request("http://test/api/courier/steadfast", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

beforeAll(async () => {
  process.env.STEADFAST_WEBHOOK_TOKEN = HOOK;
  process.env.CRON_SECRET = CRON;
  await saveSettings({
    sms: { orderPlaced: false, orderConfirmed: false, orderShipped: false, orderDelivered: false },
    maxOrdersPerPhone24h: 50,
    freeDeliveryThreshold: 0,
    minOrderAmount: 0,
  });
  const zone = await db.deliveryZone.create({ data: { code: "API_ZONE", name: "এপিআই", baseFee: 7000, extraPerKg: 2000, etaText: "১ দিন" } });
  districtId = (await db.district.create({ data: { name: "Apitown", bnName: "এপিআই", zoneId: zone.id } })).id;
  const cat = await db.category.create({ data: { name: "এপিআই", slug: "api-cat" } });
  const p = await db.product.create({
    data: { name: "api", slug: "api-product", categoryId: cat.id, variants: { create: [{ label: "১", sku: "API1", price: 50000, stockOnHand: 100, weightGrams: 500 }] } },
    include: { variants: true },
  });
  variantId = p.variants[0].id;
});

describe("Steadfast webhook", () => {
  it("refuses a missing or wrong token and bad JSON", async () => {
    expect((await hook({}, "wrong-token-wrong-token")).status).toBe(401);
    const noAuth = await steadfastHook(new Request("http://test/x", { method: "POST", body: "{}" }));
    expect(noAuth.status).toBe(401);
    expect((await hook("not json")).status).toBe(400);
    expect((await hook([1, 2])).status).toBe(400);
  });

  it("acknowledges unknown parcels without changing anything", async () => {
    const r = await hook({ notification_type: "delivery_status", consignment_id: 1, invoice: "NOPE", status: "delivered" });
    expect(r.status).toBe(200);
    expect((await r.json()).status).toBe("success");
  });

  it("logs tracking updates and delivers the order with the collected cash", async () => {
    const { order, consignmentId } = await shippedOrder();
    await hook({ notification_type: "tracking_update", consignment_id: Number(consignmentId), invoice: order.number, tracking_message: "Reached hub" });
    const r = await hook({
      notification_type: "delivery_status",
      consignment_id: Number(consignmentId),
      invoice: order.number,
      status: "Delivered",
      cod_amount: order.total / 100,
      delivery_charge: 70,
      tracking_message: "Delivered",
    });
    expect(r.status).toBe(200);
    const o = await db.order.findUniqueOrThrow({ where: { id: order.id }, include: { shipment: true, events: true } });
    expect(o.status).toBe("DELIVERED");
    expect(o.shipment?.codCollected).toBe(order.total);
    expect(o.shipment?.courierFee).toBe(7000);
    expect(o.events.some((e) => e.message?.includes("Reached hub"))).toBe(true);
    // a repeated delivery notice changes nothing
    expect((await hook({ consignment_id: Number(consignmentId), status: "delivered" })).status).toBe(200);
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("DELIVERED");
  });

  it("matches by invoice when the consignment id is missing, and sends cancelled parcels back", async () => {
    const { order } = await shippedOrder();
    await hook({ notification_type: "delivery_status", invoice: order.number, status: "cancelled" });
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("RETURNING");
  });
});

describe("cron and health", () => {
  it("syncs open parcels only with the secret", async () => {
    const { order, consignmentId } = await shippedOrder();
    await db.courierShipment.update({ where: { orderId: order.id }, data: { lastSyncedAt: null } });
    setMockStatus(consignmentId, "delivered");
    expect((await courierSync(new Request("http://test/api/cron/courier-sync"))).status).toBe(401);
    const r = await courierSync(new Request("http://test/api/cron/courier-sync", { headers: { authorization: `Bearer ${CRON}` } }));
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body.updated).toBeGreaterThanOrEqual(1);
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("DELIVERED");
  });

  it("reports health", async () => {
    const r = await health();
    expect(await r.json()).toEqual({ ok: true });
  });
});
