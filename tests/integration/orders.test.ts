import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { saveSettings } from "@/lib/settings";
import {
  CheckoutError,
  editOrder,
  OrderActionError,
  placeOrder,
  receivePartialReturn,
  transitionOrder,
  type PlaceOrderInput,
} from "@/lib/order-service";
import { adjustStock } from "@/lib/inventory";
import { applyCourierStatus, bookOrder } from "@/lib/courier";

let districtId: number;
let suburbThanaId: number;
let honey: number; // variant ids
let oil: number;
let lastOne: number;
let combo: number;
let phoneSeq = 0;

const phone = () => `0171${String(1000000 + phoneSeq++).slice(-7)}`;
let keySeq = 0;
const key = () => `test-${Date.now()}-${keySeq++}`;

function input(items: PlaceOrderInput["items"], extra: Partial<PlaceOrderInput> = {}): PlaceOrderInput {
  return {
    idempotencyKey: key(),
    name: "Test Customer",
    phone: phone(),
    districtId,
    addressLine: "House 1, Road 2, Test Area",
    items,
    ...extra,
  };
}

const stock = async (id: number) => {
  const v = await db.variant.findUniqueOrThrow({ where: { id } });
  return { onHand: v.stockOnHand, reserved: v.stockReserved };
};

beforeAll(async () => {
  await saveSettings({
    sms: { orderPlaced: false, orderConfirmed: false, orderShipped: false, orderDelivered: false },
    maxOrdersPerPhone24h: 3,
    freeDeliveryThreshold: 0,
    minOrderAmount: 0,
  });
  const inside = await db.deliveryZone.create({
    data: { code: "INSIDE_DHAKA", name: "ঢাকা", baseFee: 7000, extraPerKg: 2000, etaText: "১-২ দিন" },
  });
  const sub = await db.deliveryZone.create({
    data: { code: "SUB_DHAKA", name: "আশেপাশে", baseFee: 10000, extraPerKg: 2000, etaText: "২-৩ দিন" },
  });
  const d = await db.district.create({ data: { name: "Dhaka", bnName: "ঢাকা", zoneId: inside.id } });
  districtId = d.id;
  suburbThanaId = (await db.thana.create({ data: { districtId, name: "Savar", bnName: "সাভার", zoneId: sub.id } })).id;
  const cat = await db.category.create({ data: { name: "মধু", slug: "modhu" } });
  const mk = async (slug: string, sku: string, price: number, stockOnHand: number, grams = 800) => {
    const p = await db.product.create({
      data: { name: slug, slug, categoryId: cat.id, variants: { create: [{ label: "১", sku, price, stockOnHand, weightGrams: grams }] } },
      include: { variants: true },
    });
    return p.variants[0].id;
  };
  honey = await mk("honey", "H1", 65000, 100);
  oil = await mk("oil", "O1", 34000, 100, 1100);
  lastOne = await mk("last", "L1", 10000, 1);
  const cp = await db.product.create({
    data: {
      name: "combo",
      slug: "combo",
      categoryId: cat.id,
      isCombo: true,
      variants: { create: [{ label: "কম্বো", sku: "C1", price: 95000, weightGrams: 1900 }] },
    },
    include: { variants: true },
  });
  combo = cp.variants[0].id;
  await db.comboItem.createMany({
    data: [
      { comboVariantId: combo, componentVariantId: honey, quantity: 1 },
      { comboVariantId: combo, componentVariantId: oil, quantity: 2 },
    ],
  });
  await db.coupon.create({ data: { code: "FIFTY", type: "FIXED", value: 5000, usageLimit: 1 } });
});

describe("placing orders", () => {
  it("reserves stock and prices the order on the server", async () => {
    const before = await stock(honey);
    const { order } = await placeOrder(input([{ variantId: honey, quantity: 2 }]));
    expect(order.number).toMatch(/^GS-\d{6}-\d{4}$/);
    expect(order.subtotal).toBe(130000);
    // 1600 g: base 1 kg + 1 started extra kg
    expect(order.deliveryFee).toBe(9000);
    expect(order.total).toBe(139000);
    expect(order.codAmount).toBe(order.total);
    expect(order.riskFlags).toContain("NEW_CUSTOMER");
    const after = await stock(honey);
    expect(after.reserved - before.reserved).toBe(2);
    expect(after.onHand).toBe(before.onHand);
    const moves = await db.stockMovement.count({ where: { orderId: order.id, reason: "ORDER_RESERVE" } });
    expect(moves).toBe(1);
  });

  it("uses the thana's zone over the district's", async () => {
    const { order } = await placeOrder(input([{ variantId: honey, quantity: 1 }], { thanaId: suburbThanaId }));
    expect(order.deliveryFee).toBe(10000);
    expect(order.thanaName).toBe("Savar");
  });

  it("returns the same order for a repeated submit", async () => {
    const i = input([{ variantId: oil, quantity: 1 }]);
    const before = await stock(oil);
    const a = await placeOrder(i);
    const b = await placeOrder(i);
    expect(b.duplicate).toBe(true);
    expect(b.order.id).toBe(a.order.id);
    expect((await stock(oil)).reserved - before.reserved).toBe(1);
  });

  it("sells the last unit to exactly one of two simultaneous buyers", async () => {
    const results = await Promise.allSettled([
      placeOrder(input([{ variantId: lastOne, quantity: 1 }])),
      placeOrder(input([{ variantId: lastOne, quantity: 1 }])),
    ]);
    const ok = results.filter((r) => r.status === "fulfilled");
    const failed = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(1);
    expect(failed[0].reason).toBeInstanceOf(CheckoutError);
    expect(failed[0].reason.code).toBe("OUT_OF_STOCK");
    const s = await stock(lastOne);
    expect(s).toEqual({ onHand: 1, reserved: 1 });
  });

  it("reserves a combo's components, not the combo", async () => {
    const h = await stock(honey);
    const o = await stock(oil);
    await placeOrder(input([{ variantId: combo, quantity: 2 }]));
    expect((await stock(honey)).reserved - h.reserved).toBe(2);
    expect((await stock(oil)).reserved - o.reserved).toBe(4);
    expect((await stock(combo)).reserved).toBe(0);
  });

  it("merges duplicate lines and rejects bad quantities", async () => {
    await expect(placeOrder(input([{ variantId: honey, quantity: 0 }]))).rejects.toMatchObject({ code: "INVALID" });
    await expect(placeOrder(input([{ variantId: honey, quantity: 51 }]))).rejects.toMatchObject({ code: "INVALID" });
    await expect(placeOrder(input([]))).rejects.toMatchObject({ code: "EMPTY" });
    const { order } = await placeOrder(input([{ variantId: honey, quantity: 1 }, { variantId: honey, quantity: 2 }]));
    const items = await db.orderItem.findMany({ where: { orderId: order.id } });
    expect(items).toHaveLength(1);
    expect(items[0].quantity).toBe(3);
  });

  it("rejects invalid phone numbers", async () => {
    await expect(placeOrder(input([{ variantId: honey, quantity: 1 }], { phone: "01212345678" }))).rejects.toMatchObject({ code: "PHONE" });
  });

  it("blocks blocked numbers and limits orders per phone per day", async () => {
    const p = phone();
    await db.blockEntry.create({ data: { type: "PHONE", value: p } });
    await expect(placeOrder(input([{ variantId: honey, quantity: 1 }], { phone: p }))).rejects.toMatchObject({ code: "BLOCKED" });

    const q = phone();
    for (let i = 0; i < 3; i++) await placeOrder(input([{ variantId: honey, quantity: 1 }], { phone: q }));
    await expect(placeOrder(input([{ variantId: honey, quantity: 1 }], { phone: q }))).rejects.toMatchObject({ code: "TOO_MANY" });
    // staff-entered orders are not limited
    await expect(placeOrder(input([{ variantId: honey, quantity: 1 }], { phone: q, trusted: true, source: "admin" }))).resolves.toBeTruthy();
  });

  it("applies a coupon once and gives it back when the order is cancelled", async () => {
    const { order } = await placeOrder(input([{ variantId: honey, quantity: 1 }], { couponCode: "fifty" }));
    expect(order.discount).toBe(5000);
    await expect(placeOrder(input([{ variantId: honey, quantity: 1 }], { couponCode: "FIFTY" }))).rejects.toMatchObject({ code: "COUPON" });
    await transitionOrder(order.id, "CANCELLED", { cancelReason: "customer changed mind" });
    expect((await db.coupon.findUniqueOrThrow({ where: { code: "FIFTY" } })).usedCount).toBe(0);
  });
});

describe("order lifecycle", () => {
  it("cancel releases, ship deducts, return restocks", async () => {
    const start = await stock(oil);
    const { order } = await placeOrder(input([{ variantId: oil, quantity: 3 }]));
    await transitionOrder(order.id, "CONFIRMED");
    await transitionOrder(order.id, "PACKED");
    await transitionOrder(order.id, "SHIPPED");
    let s = await stock(oil);
    expect(s.onHand).toBe(start.onHand - 3);
    expect(s.reserved).toBe(start.reserved);
    await transitionOrder(order.id, "RETURNING");
    await transitionOrder(order.id, "RETURNED");
    s = await stock(oil);
    expect(s).toEqual(start);

    const { order: o2 } = await placeOrder(input([{ variantId: oil, quantity: 2 }]));
    await transitionOrder(o2.id, "CANCELLED");
    expect(await stock(oil)).toEqual(start);
    const ev = await db.orderEvent.findMany({ where: { orderId: order.id, type: "STATUS" } });
    expect(ev.map((e) => e.toStatus)).toEqual(["PENDING", "CONFIRMED", "PACKED", "SHIPPED", "RETURNING", "RETURNED"]);
  });

  it("refuses transitions that skip steps or undo final states", async () => {
    const { order } = await placeOrder(input([{ variantId: honey, quantity: 1 }]));
    await expect(transitionOrder(order.id, "DELIVERED")).rejects.toBeInstanceOf(OrderActionError);
    await transitionOrder(order.id, "CANCELLED");
    await expect(transitionOrder(order.id, "CONFIRMED")).rejects.toBeInstanceOf(OrderActionError);
  });

  it("counts sales on delivery", async () => {
    const before = (await db.product.findFirstOrThrow({ where: { slug: "honey" } })).soldCount;
    const { order } = await placeOrder(input([{ variantId: honey, quantity: 2 }]));
    await transitionOrder(order.id, "CONFIRMED");
    await transitionOrder(order.id, "SHIPPED");
    await transitionOrder(order.id, "DELIVERED");
    const after = (await db.product.findFirstOrThrow({ where: { slug: "honey" } })).soldCount;
    expect(after - before).toBe(2);
  });

  it("handles a partial delivery and its returned items", async () => {
    const start = await stock(honey);
    const { order } = await placeOrder(input([{ variantId: honey, quantity: 3 }]));
    await transitionOrder(order.id, "CONFIRMED");
    await transitionOrder(order.id, "SHIPPED");
    const item = await db.orderItem.findFirstOrThrow({ where: { orderId: order.id } });
    await expect(transitionOrder(order.id, "PARTIAL_DELIVERED", { deliveredQty: {} })).rejects.toBeInstanceOf(OrderActionError);
    await transitionOrder(order.id, "PARTIAL_DELIVERED", { deliveredQty: { [item.id]: 1 } });
    await receivePartialReturn(order.id);
    const s = await stock(honey);
    expect(s.onHand).toBe(start.onHand - 1);
    expect(s.reserved).toBe(start.reserved);
    await expect(receivePartialReturn(order.id)).rejects.toBeInstanceOf(OrderActionError);
  });

  it("edits an order before shipping and moves the reservation", async () => {
    const h = await stock(honey);
    const o = await stock(oil);
    const { order } = await placeOrder(input([{ variantId: honey, quantity: 2 }]));
    const edited = await editOrder(order.id, { items: [{ variantId: honey, quantity: 1 }, { variantId: oil, quantity: 1 }], thanaId: suburbThanaId });
    expect(edited.subtotal).toBe(65000 + 34000);
    expect(edited.deliveryFee).toBe(10000 + 2000); // 1.9 kg in the suburb zone
    expect((await stock(honey)).reserved - h.reserved).toBe(1);
    expect((await stock(oil)).reserved - o.reserved).toBe(1);
    await transitionOrder(order.id, "CONFIRMED");
    await transitionOrder(order.id, "SHIPPED");
    await expect(editOrder(order.id, { addressLine: "New address line here" })).rejects.toBeInstanceOf(OrderActionError);
  });

  it("refuses an edit that needs more stock than there is", async () => {
    const { order } = await placeOrder(input([{ variantId: honey, quantity: 1 }]));
    await expect(editOrder(order.id, { items: [{ variantId: lastOne, quantity: 5 }] })).rejects.toBeInstanceOf(OrderActionError);
    // nothing changed
    const items = await db.orderItem.findMany({ where: { orderId: order.id } });
    expect(items.map((i) => i.variantId)).toEqual([honey]);
  });
});

describe("stock adjustments", () => {
  it("cannot take on-hand below what open orders reserve", async () => {
    const s = await stock(lastOne); // 1 on hand, 1 reserved
    await expect(db.$transaction((tx) => adjustStock(tx, lastOne, -1, { reason: "ADJUSTMENT", note: "lost" }))).rejects.toThrow();
    await db.$transaction((tx) => adjustStock(tx, lastOne, 5, { reason: "RESTOCK", note: "new batch" }));
    expect((await stock(lastOne)).onHand).toBe(s.onHand + 5);
  });
});

describe("courier", () => {
  it("books a confirmed order, ships it, and follows the courier to delivered", async () => {
    const { order } = await placeOrder(input([{ variantId: honey, quantity: 1 }]));
    await expect(bookOrder(order.id)).rejects.toBeInstanceOf(OrderActionError); // not confirmed yet
    await transitionOrder(order.id, "CONFIRMED");
    const r = await bookOrder(order.id);
    expect(r.trackingCode).toMatch(/^MOCK/);
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("SHIPPED");
    await expect(bookOrder(order.id)).rejects.toBeInstanceOf(OrderActionError); // no double booking
    await applyCourierStatus(order.id, "hold");
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("SHIPPED");
    await applyCourierStatus(order.id, "delivered", { codCollected: order.total });
    const done = await db.order.findUniqueOrThrow({ where: { id: order.id }, include: { shipment: true } });
    expect(done.status).toBe("DELIVERED");
    expect(done.shipment?.codCollected).toBe(order.total);
  });

  it("moves a cancelled parcel to returning", async () => {
    const { order } = await placeOrder(input([{ variantId: oil, quantity: 1 }]));
    await transitionOrder(order.id, "CONFIRMED");
    await bookOrder(order.id);
    await applyCourierStatus(order.id, "cancelled");
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("RETURNING");
  });
});
