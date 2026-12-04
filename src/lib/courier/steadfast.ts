/**
 * Steadfast Courier API v1 (https://portal.packzy.com/api/v1).
 * Auth: Api-Key + Secret-Key headers. Free-text address, so no area mapping is needed.
 */
import { CourierError, type BookingInput, type BookingResult, type CourierProvider, type FraudReport } from "./types";

const BASE = process.env.STEADFAST_BASE_URL || "https://portal.packzy.com/api/v1";

async function call<T = Record<string, unknown>>(path: string, init?: RequestInit): Promise<T> {
  const key = process.env.STEADFAST_API_KEY;
  const secret = process.env.STEADFAST_SECRET_KEY;
  if (!key || !secret) throw new CourierError("Steadfast API keys are not set (STEADFAST_API_KEY, STEADFAST_SECRET_KEY).");
  const res = await fetch(BASE + path, {
    ...init,
    headers: { "Api-Key": key, "Secret-Key": secret, "Content-Type": "application/json", Accept: "application/json" },
    signal: AbortSignal.timeout(20000),
    cache: "no-store",
  });
  const text = await res.text();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new CourierError(`Steadfast returned ${res.status}: ${text.slice(0, 200)}`);
  }
  if (!res.ok) throw new CourierError(`Steadfast error ${res.status}`, json);
  return json as T;
}

function body(i: BookingInput) {
  return {
    invoice: i.invoice,
    recipient_name: i.recipientName,
    recipient_phone: i.recipientPhone,
    recipient_address: i.recipientAddress.slice(0, 250),
    cod_amount: i.codAmount,
    note: i.note?.slice(0, 200) || undefined,
  };
}

type Consignment = { consignment_id: number | string; tracking_code: string; status: string; invoice?: string };

export const steadfast: CourierProvider = {
  name: "steadfast",

  async book(input) {
    const r = await call<{ status: number; message?: string; consignment?: Consignment; errors?: unknown }>("/create_order", {
      method: "POST",
      body: JSON.stringify(body(input)),
    });
    if (r.status !== 200 || !r.consignment) throw new CourierError(r.message || "Steadfast did not accept the parcel", r);
    return {
      consignmentId: String(r.consignment.consignment_id),
      trackingCode: r.consignment.tracking_code,
      rawStatus: r.consignment.status,
      payload: r,
    } satisfies BookingResult;
  },

  async bookMany(inputs) {
    const r = await call<{ status?: number; data?: (Consignment & { status: string; invoice: string })[] } | (Consignment & { status: string; invoice: string })[]>(
      "/create_order/bulk-order",
      { method: "POST", body: JSON.stringify({ data: inputs.map(body) }) },
    );
    const rows = Array.isArray(r) ? r : (r.data ?? []);
    return inputs.map((i) => {
      const row = rows.find((x) => x.invoice === i.invoice);
      if (!row || !row.consignment_id || row.status === "error") return { error: "Not accepted by Steadfast", invoice: i.invoice };
      return { consignmentId: String(row.consignment_id), trackingCode: row.tracking_code, rawStatus: "in_review", payload: row };
    });
  },

  async status(consignmentId) {
    const r = await call<{ status: number; delivery_status?: string }>(`/status_by_cid/${encodeURIComponent(consignmentId)}`);
    if (!r.delivery_status) throw new CourierError("No status in Steadfast response", r);
    return r.delivery_status;
  },

  async balance() {
    const r = await call<{ current_balance?: number }>("/get_balance");
    return typeof r.current_balance === "number" ? r.current_balance : null;
  },

  async fraudCheck(phone) {
    const r = await call<Record<string, unknown>>(`/fraud_check/score/${encodeURIComponent(phone)}`);
    const num = (...keys: string[]) => {
      for (const k of keys) {
        const v = r[k];
        if (typeof v === "number") return v;
        if (typeof v === "string" && /^\d+$/.test(v)) return Number(v);
      }
      return 0;
    };
    const delivered = num("total_delivered", "success", "delivered");
    const cancelled = num("total_cancelled", "cancel", "cancelled");
    const total = num("total_parcels", "total") || delivered + cancelled;
    return { total, delivered, cancelled, raw: r } satisfies FraudReport;
  },

  trackingUrl(code) {
    return `https://steadfast.com.bd/t/${encodeURIComponent(code)}`;
  },
};
