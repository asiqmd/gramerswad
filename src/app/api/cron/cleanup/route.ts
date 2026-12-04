import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { bearerOk } from "@/lib/server/bearer";

export const dynamic = "force-dynamic";

/** Daily: drop expired OTP codes and stale, never-recovered abandoned checkouts. Orders are never touched. */
async function handle(request: Request) {
  if (!bearerOk(request, process.env.CRON_SECRET, true)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const day = 24 * 60 * 60 * 1000;
  const otp = await db.otpCode.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - day) } } });
  const abandoned = await db.abandonedCheckout.deleteMany({
    where: { status: { in: ["OPEN", "DISMISSED"] }, updatedAt: { lt: new Date(Date.now() - 60 * day) } },
  });
  return NextResponse.json({ otpDeleted: otp.count, abandonedDeleted: abandoned.count });
}

export const GET = handle;
export const POST = handle;
