/**
 * Development courier: books instantly and keeps statuses in memory so the whole order
 * flow can be tried without a Steadfast account. Set COURIER_PROVIDER=steadfast in production.
 */
import type { CourierProvider } from "./types";

const g = globalThis as unknown as { __mockCourier?: Map<string, string> };
const statuses = (g.__mockCourier ??= new Map());
let seq = 1000;

export const mockCourier: CourierProvider = {
  name: "mock",
  async book(input) {
    const id = String(Date.now()).slice(-6) + String(seq++);
    statuses.set(id, "in_review");
    return { consignmentId: id, trackingCode: "MOCK" + id, rawStatus: "in_review", payload: { mock: true, invoice: input.invoice } };
  },
  async bookMany(inputs) {
    return Promise.all(inputs.map((i) => this.book(i)));
  },
  async status(id) {
    return statuses.get(id) ?? "pending";
  },
  async balance() {
    return 0;
  },
  async fraudCheck() {
    return { total: 0, delivered: 0, cancelled: 0, raw: { mock: true } };
  },
  trackingUrl(code) {
    return `#mock-${code}`;
  },
};

/** For tests and the admin "simulate" button in development. */
export function setMockStatus(consignmentId: string, status: string) {
  statuses.set(consignmentId, status);
}
