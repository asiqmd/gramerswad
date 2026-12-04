import { NextResponse } from "next/server";
import { handleCourierWebhook } from "@/lib/courier";
import { bearerOk } from "@/lib/server/bearer";

export const dynamic = "force-dynamic";

/**
 * Steadfast webhook. In the Steadfast portal set:
 *   Callback URL  https://gramerswad.com/api/courier/steadfast
 *   Auth token    the value of STEADFAST_WEBHOOK_TOKEN
 * Steadfast sends `delivery_status` and `tracking_update` notifications as JSON.
 */
export async function POST(request: Request) {
  if (!bearerOk(request, process.env.STEADFAST_WEBHOOK_TOKEN)) {
    return NextResponse.json({ status: "error", message: "Unauthorized" }, { status: 401 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ status: "error", message: "Invalid JSON" }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ status: "error", message: "Invalid payload" }, { status: 400 });
  }
  try {
    const r = await handleCourierWebhook(body as Record<string, unknown>);
    // Unknown consignments are acknowledged so Steadfast does not retry forever.
    return NextResponse.json({ status: "success", message: r.ok ? "Webhook received successfully." : "Ignored: unknown consignment." });
  } catch (e) {
    console.error("[steadfast webhook]", e);
    return NextResponse.json({ status: "error", message: "Could not process" }, { status: 500 });
  }
}
