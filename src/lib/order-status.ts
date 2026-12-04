import type { OrderStatus } from "@/generated/prisma/enums";

export const STATUS_ORDER: OrderStatus[] = [
  "PENDING",
  "CONFIRMED",
  "PACKED",
  "ON_HOLD",
  "SHIPPED",
  "DELIVERED",
  "PARTIAL_DELIVERED",
  "RETURNING",
  "RETURNED",
  "CANCELLED",
];

/** Which status changes staff may make. Courier sync uses the same table. */
export const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["CONFIRMED", "ON_HOLD", "CANCELLED"],
  CONFIRMED: ["PACKED", "SHIPPED", "ON_HOLD", "CANCELLED"],
  PACKED: ["SHIPPED", "CONFIRMED", "ON_HOLD", "CANCELLED"],
  ON_HOLD: ["CONFIRMED", "PACKED", "CANCELLED"],
  SHIPPED: ["DELIVERED", "PARTIAL_DELIVERED", "RETURNING", "RETURNED"],
  RETURNING: ["RETURNED", "DELIVERED"],
  DELIVERED: ["RETURNING"],
  PARTIAL_DELIVERED: [],
  RETURNED: [],
  CANCELLED: [],
};

export const PRE_SHIP: OrderStatus[] = ["PENDING", "CONFIRMED", "PACKED", "ON_HOLD"];

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export const STATUS_LABEL_EN: Record<OrderStatus, string> = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  PACKED: "Packed",
  ON_HOLD: "On hold",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  PARTIAL_DELIVERED: "Partly delivered",
  RETURNING: "Returning",
  RETURNED: "Returned",
  CANCELLED: "Cancelled",
};

export const STATUS_LABEL_BN: Record<OrderStatus, string> = {
  PENDING: "অর্ডার পেয়েছি",
  CONFIRMED: "নিশ্চিত হয়েছে",
  PACKED: "প্যাক করা হয়েছে",
  ON_HOLD: "অপেক্ষায় আছে",
  SHIPPED: "কুরিয়ারে দেওয়া হয়েছে",
  DELIVERED: "ডেলিভারি হয়েছে",
  PARTIAL_DELIVERED: "আংশিক ডেলিভারি",
  RETURNING: "ফেরত আসছে",
  RETURNED: "ফেরত এসেছে",
  CANCELLED: "বাতিল হয়েছে",
};

/** Tailwind classes for status pills (admin). Text/background pairs meet 4.5:1. */
export const STATUS_TONE: Record<OrderStatus, string> = {
  PENDING: "bg-amber-100 text-amber-900",
  CONFIRMED: "bg-sky-100 text-sky-900",
  PACKED: "bg-indigo-100 text-indigo-900",
  ON_HOLD: "bg-orange-100 text-orange-900",
  SHIPPED: "bg-violet-100 text-violet-900",
  DELIVERED: "bg-emerald-100 text-emerald-900",
  PARTIAL_DELIVERED: "bg-teal-100 text-teal-900",
  RETURNING: "bg-rose-100 text-rose-900",
  RETURNED: "bg-rose-200 text-rose-950",
  CANCELLED: "bg-stone-200 text-stone-800",
};

/** Customer-facing tracking steps. */
export const TRACK_STEPS: OrderStatus[] = ["PENDING", "CONFIRMED", "PACKED", "SHIPPED", "DELIVERED"];
