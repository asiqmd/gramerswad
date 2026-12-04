/** Client-safe labels shared by admin screens. */
export const RISK_LABEL: Record<string, { label: string; hint: string; tone: "red" | "amber" | "stone" }> = {
  REPEAT_24H: { label: "Repeat order", hint: "Same phone ordered in the last 24 hours. Check it isn't a duplicate.", tone: "amber" },
  FAST_CHECKOUT: { label: "Very fast checkout", hint: "Checkout took under 12 seconds. Bots and pranks are often this fast.", tone: "amber" },
  NEW_CUSTOMER: { label: "First order", hint: "No earlier orders from this phone. Call to confirm.", tone: "stone" },
  PAST_CANCELS: { label: "Past cancels", hint: "This phone has 2 or more cancelled or returned orders.", tone: "red" },
  HIGH_VALUE: { label: "High value", hint: "Order total is above the high-value limit in Settings.", tone: "amber" },
};

export const SOURCE_LABEL: Record<string, string> = { web: "Website", admin: "Phone order", abandoned: "Recovered cart", landing: "Landing page" };

export const CANCEL_REASONS = [
  "Customer cancelled",
  "Couldn't reach the customer",
  "Fake or prank order",
  "Duplicate order",
  "Out of stock",
  "Delivery area not covered",
  "Other",
];

export const HANDOVER_HOURS = 48;

/** Hours left to hand the parcel to the courier (Digital Commerce Guidelines: 48 h). */
export function handoverLeft(fromIso: string, now = Date.now()) {
  const ms = new Date(fromIso).getTime() + HANDOVER_HOURS * 3600_000 - now;
  return Math.round(ms / 3600_000);
}
