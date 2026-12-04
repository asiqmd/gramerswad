import { describe, expect, it } from "vitest";
import { couponDiscount, deliveryFeeFor, priceCart, type PricingCoupon } from "@/lib/pricing";

const zone = { baseFee: 7000, baseWeightGrams: 1000, extraPerKg: 2000 };
const line = (price: number, qty: number, grams = 500, free = false) => ({
  variantId: price,
  unitPrice: price,
  quantity: qty,
  weightGrams: grams,
  freeDelivery: free,
});

describe("deliveryFeeFor", () => {
  it("charges the base fee up to the base weight", () => {
    expect(deliveryFeeFor(zone, 0)).toBe(7000);
    expect(deliveryFeeFor(zone, 1000)).toBe(7000);
  });
  it("adds one charge per started extra kg", () => {
    expect(deliveryFeeFor(zone, 1001)).toBe(9000);
    expect(deliveryFeeFor(zone, 2000)).toBe(9000);
    expect(deliveryFeeFor(zone, 3500)).toBe(13000);
  });
});

describe("couponDiscount", () => {
  const fixed: PricingCoupon = { code: "A", type: "FIXED", value: 5000, minSubtotal: 0, maxDiscount: null };
  const pct: PricingCoupon = { code: "B", type: "PERCENT", value: 10, minSubtotal: 0, maxDiscount: 20000 };
  it("never discounts more than the subtotal", () => {
    expect(couponDiscount(fixed, 3000)).toBe(3000);
  });
  it("caps percent discounts", () => {
    expect(couponDiscount(pct, 100000)).toBe(10000);
    expect(couponDiscount(pct, 500000)).toBe(20000);
  });
  it("rounds percent discounts down to the paisa", () => {
    expect(couponDiscount({ ...pct, maxDiscount: null }, 12345)).toBe(1234);
  });
});

describe("priceCart", () => {
  it("sums lines, weight and delivery", () => {
    const r = priceCart({ lines: [line(22000, 2, 1050), line(34000, 1, 1100)], zone });
    expect(r.subtotal).toBe(78000);
    expect(r.weightGrams).toBe(3200);
    expect(r.deliveryFee).toBe(7000 + 3 * 2000);
    expect(r.total).toBe(78000 + 13000);
  });
  it("is free when every line is free-delivery", () => {
    const r = priceCart({ lines: [line(95000, 1, 2500, true)], zone });
    expect(r.deliveryFee).toBe(0);
    expect(r.freeDeliveryReason).toBe("product");
  });
  it("is not free when only some lines are free-delivery", () => {
    const r = priceCart({ lines: [line(95000, 1, 500, true), line(100, 1)], zone });
    expect(r.deliveryFee).toBe(7000);
  });
  it("applies the free-delivery threshold after the discount", () => {
    const coupon: PricingCoupon = { code: "X", type: "FIXED", value: 10000, minSubtotal: 0, maxDiscount: null };
    const below = priceCart({ lines: [line(105000, 1)], zone, coupon, freeDeliveryThreshold: 100000 });
    expect(below.deliveryFee).toBe(7000);
    const above = priceCart({ lines: [line(115000, 1)], zone, coupon, freeDeliveryThreshold: 100000 });
    expect(above.deliveryFee).toBe(0);
    expect(above.freeDeliveryReason).toBe("threshold");
  });
  it("reports an unmet coupon minimum and gives no discount", () => {
    const coupon: PricingCoupon = { code: "M", type: "FIXED", value: 5000, minSubtotal: 50000, maxDiscount: null };
    const r = priceCart({ lines: [line(30000, 1)], zone, coupon });
    expect(r.discount).toBe(0);
    expect(r.couponError).toBe("minimum");
  });
  it("supports free-delivery coupons", () => {
    const coupon: PricingCoupon = { code: "F", type: "FREE_DELIVERY", value: 0, minSubtotal: 0, maxDiscount: null };
    const r = priceCart({ lines: [line(30000, 1)], zone, coupon });
    expect(r.deliveryFee).toBe(0);
    expect(r.freeDeliveryReason).toBe("coupon");
    expect(r.total).toBe(30000);
  });
  it("charges nothing for delivery before a zone is chosen", () => {
    expect(priceCart({ lines: [line(100, 1)], zone: null }).deliveryFee).toBe(0);
  });
});
