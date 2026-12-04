/**
 * Cart pricing. Pure functions: no database access, so they are easy to test and are
 * used both for the live checkout summary and for the authoritative server-side total.
 */

export type PricingLine = {
  variantId: number;
  unitPrice: number; // paisa
  quantity: number;
  weightGrams: number;
  freeDelivery: boolean;
};

export type PricingZone = {
  baseFee: number;
  baseWeightGrams: number;
  extraPerKg: number;
};

export type PricingCoupon = {
  code: string;
  type: "FIXED" | "PERCENT" | "FREE_DELIVERY";
  value: number;
  minSubtotal: number;
  maxDiscount: number | null;
};

export type PricingResult = {
  subtotal: number;
  discount: number;
  deliveryFee: number;
  total: number;
  weightGrams: number;
  freeDeliveryReason: null | "threshold" | "product" | "coupon";
  couponError: string | null;
};

export function deliveryFeeFor(zone: PricingZone, weightGrams: number): number {
  const extraGrams = Math.max(0, weightGrams - zone.baseWeightGrams);
  const extraKg = Math.ceil(extraGrams / 1000);
  return zone.baseFee + extraKg * zone.extraPerKg;
}

export function couponDiscount(coupon: PricingCoupon, subtotal: number): number {
  if (coupon.type === "FIXED") return Math.min(coupon.value, subtotal);
  if (coupon.type === "PERCENT") {
    const d = Math.floor((subtotal * coupon.value) / 100);
    return Math.min(coupon.maxDiscount ?? d, d, subtotal);
  }
  return 0;
}

export function priceCart(opts: {
  lines: PricingLine[];
  zone: PricingZone | null;
  coupon?: PricingCoupon | null;
  freeDeliveryThreshold?: number;
}): PricingResult {
  const { lines, zone, coupon, freeDeliveryThreshold = 0 } = opts;
  const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  const weightGrams = lines.reduce((s, l) => s + l.weightGrams * l.quantity, 0);

  let discount = 0;
  let couponError: string | null = null;
  let couponFreeDelivery = false;
  if (coupon) {
    if (subtotal < coupon.minSubtotal) {
      couponError = "minimum";
    } else {
      discount = couponDiscount(coupon, subtotal);
      couponFreeDelivery = coupon.type === "FREE_DELIVERY";
    }
  }

  let deliveryFee = zone ? deliveryFeeFor(zone, weightGrams) : 0;
  let freeDeliveryReason: PricingResult["freeDeliveryReason"] = null;
  if (lines.length && lines.every((l) => l.freeDelivery)) freeDeliveryReason = "product";
  else if (freeDeliveryThreshold > 0 && subtotal - discount >= freeDeliveryThreshold) freeDeliveryReason = "threshold";
  else if (couponFreeDelivery) freeDeliveryReason = "coupon";
  if (freeDeliveryReason) deliveryFee = 0;

  return {
    subtotal,
    discount,
    deliveryFee,
    total: subtotal - discount + deliveryFee,
    weightGrams,
    freeDeliveryReason,
    couponError,
  };
}
