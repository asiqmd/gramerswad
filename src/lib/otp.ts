/**
 * Phone OTP: 6 digits, hashed with the session secret, 5-minute expiry, 5 attempts,
 * one SMS per minute and five per hour per number.
 */
import crypto from "node:crypto";
import { db } from "./db";
import { sendSms, smsText } from "./sms";
import { enDigits } from "./bn";

const TTL_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 5;

function hash(phone: string, code: string) {
  return crypto
    .createHmac("sha256", process.env.SESSION_SECRET ?? "dev")
    .update(`${phone}:${code}`)
    .digest("hex");
}

export type OtpPurpose = "CHECKOUT" | "LOGIN";

export async function issueOtp(phone: string, purpose: OtpPurpose, ip?: string | null) {
  const now = Date.now();
  const recent = await db.otpCode.findMany({
    where: { phone, createdAt: { gte: new Date(now - 3600_000) } },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  if (recent[0] && now - recent[0].createdAt.getTime() < 60_000) {
    return { ok: false as const, retryAfter: Math.ceil((60_000 - (now - recent[0].createdAt.getTime())) / 1000), reason: "WAIT" as const };
  }
  if (recent.length >= 5) return { ok: false as const, retryAfter: 3600, reason: "LIMIT" as const };
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  await db.otpCode.create({ data: { phone, purpose, codeHash: hash(phone, code), expiresAt: new Date(now + TTL_MS), ip: ip ?? null } });
  const sent = await sendSms(phone, smsText.otp(code), `OTP_${purpose}`);
  const devCode = process.env.NODE_ENV !== "production" && (process.env.SMS_PROVIDER ?? "log") === "log" ? code : undefined;
  return { ok: true as const, sent, devCode };
}

export async function verifyOtp(phone: string, purpose: OtpPurpose, code: string): Promise<"OK" | "WRONG" | "EXPIRED" | "LOCKED"> {
  const clean = enDigits(code).replace(/\D/g, "");
  const row = await db.otpCode.findFirst({
    where: { phone, purpose, consumedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (!row || row.expiresAt < new Date()) return "EXPIRED";
  if (row.attempts >= MAX_ATTEMPTS) return "LOCKED";
  const ok = clean.length === 6 && crypto.timingSafeEqual(Buffer.from(row.codeHash), Buffer.from(hash(phone, clean)));
  if (!ok) {
    await db.otpCode.update({ where: { id: row.id }, data: { attempts: { increment: 1 } } });
    return row.attempts + 1 >= MAX_ATTEMPTS ? "LOCKED" : "WRONG";
  }
  await db.otpCode.update({ where: { id: row.id }, data: { consumedAt: new Date() } });
  return "OK";
}

export const OTP_MESSAGES = {
  WRONG: "কোডটি সঠিক নয়, আবার চেষ্টা করুন।",
  EXPIRED: "কোডের মেয়াদ শেষ, নতুন কোড নিন।",
  LOCKED: "অনেকবার ভুল কোড দেওয়া হয়েছে, নতুন কোড নিন।",
  WAIT: "একটু পরে আবার কোড চাইতে পারবেন।",
  LIMIT: "এক ঘণ্টায় অনেকবার কোড চাওয়া হয়েছে, পরে চেষ্টা করুন।",
};
