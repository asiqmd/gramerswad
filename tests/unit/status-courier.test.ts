import { describe, expect, it } from "vitest";
import { canTransition, PRE_SHIP, TRANSITIONS } from "@/lib/order-status";
import { courierTarget } from "@/lib/courier";
import { diffNeeds } from "@/lib/inventory";

describe("order transitions", () => {
  it("cannot leave final states", () => {
    for (const s of ["RETURNED", "CANCELLED", "PARTIAL_DELIVERED"] as const) expect(TRANSITIONS[s]).toEqual([]);
  });
  it("cannot cancel after shipping", () => {
    expect(canTransition("SHIPPED", "CANCELLED")).toBe(false);
    for (const s of PRE_SHIP) expect(canTransition(s, "CANCELLED")).toBe(true);
  });
  it("cannot skip confirmation", () => {
    expect(canTransition("PENDING", "SHIPPED")).toBe(false);
    expect(canTransition("PENDING", "DELIVERED")).toBe(false);
  });
});

describe("courier status mapping", () => {
  it("maps final statuses only", () => {
    expect(courierTarget("delivered")).toBe("DELIVERED");
    expect(courierTarget("Delivered ")).toBe("DELIVERED");
    expect(courierTarget("cancelled")).toBe("RETURNING");
    expect(courierTarget("partial_delivered")).toBeNull();
    expect(courierTarget("delivered_approval_pending")).toBeNull();
    expect(courierTarget("in_review")).toBeNull();
    expect(courierTarget("hold")).toBeNull();
  });
});

describe("diffNeeds", () => {
  it("splits a change into release and reserve", () => {
    const before = new Map([[1, 2], [2, 1]]);
    const after = new Map([[1, 3], [3, 1]]);
    const { release, reserve } = diffNeeds(before, after);
    expect([...reserve]).toEqual([[1, 1], [3, 1]]);
    expect([...release]).toEqual([[2, 1]]);
  });
});
