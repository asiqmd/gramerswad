/**
 * Meta Conversions API: server-side Purchase, deduplicated with the browser Pixel via event_id
 * (the order number). Does nothing unless FB_PIXEL_ID and FB_CAPI_TOKEN are set.
 */
import crypto from "node:crypto";

const sha = (v: string) => crypto.createHash("sha256").update(v.trim().toLowerCase()).digest("hex");

export async function capiPurchase(o: {
  number: string;
  total: number; // paisa
  phone: string; // 01XXXXXXXXX
  name: string;
  district?: string | null;
  items: { variantId: number; quantity: number; unitPrice: number }[];
  ip?: string | null;
  userAgent?: string | null;
  fbp?: string | null;
  fbc?: string | null;
  url?: string;
}) {
  const pixel = process.env.FB_PIXEL_ID;
  const token = process.env.FB_CAPI_TOKEN;
  if (!pixel || !token) return;
  const version = process.env.FB_GRAPH_VERSION || "v23.0";
  const [first, ...rest] = o.name.trim().split(/\s+/);
  const body = {
    data: [
      {
        event_name: "Purchase",
        event_time: Math.floor(Date.now() / 1000),
        event_id: o.number,
        action_source: "website",
        event_source_url: o.url,
        user_data: {
          ph: [sha("88" + o.phone)],
          fn: first ? [sha(first)] : undefined,
          ln: rest.length ? [sha(rest.join(" "))] : undefined,
          ct: o.district ? [sha(o.district.replace(/\s+/g, ""))] : undefined,
          country: [sha("bd")],
          client_ip_address: o.ip || undefined,
          client_user_agent: o.userAgent || undefined,
          fbp: o.fbp || undefined,
          fbc: o.fbc || undefined,
        },
        custom_data: {
          currency: "BDT",
          value: o.total / 100,
          order_id: o.number,
          content_type: "product",
          content_ids: o.items.map((i) => String(i.variantId)),
          contents: o.items.map((i) => ({ id: String(i.variantId), quantity: i.quantity, item_price: i.unitPrice / 100 })),
          num_items: o.items.reduce((n, i) => n + i.quantity, 0),
        },
      },
    ],
    ...(process.env.FB_TEST_EVENT_CODE ? { test_event_code: process.env.FB_TEST_EVENT_CODE } : {}),
  };
  try {
    const res = await fetch(`https://graph.facebook.com/${version}/${pixel}/events?access_token=${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.error("CAPI error", res.status, (await res.text()).slice(0, 300));
  } catch (e) {
    console.error("CAPI failed", e);
  }
}
