import { NextResponse } from "next/server";
import { syncOpenShipments } from "@/lib/courier";
import { bearerOk } from "@/lib/server/bearer";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Every 30 minutes: ask the courier about every shipped/returning parcel the webhook has not updated lately. */
async function handle(request: Request) {
  if (!bearerOk(request, process.env.CRON_SECRET, true)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const started = Date.now();
  const r = await syncOpenShipments();
  return NextResponse.json({ ...r, ms: Date.now() - started });
}

export const GET = handle;
export const POST = handle;
