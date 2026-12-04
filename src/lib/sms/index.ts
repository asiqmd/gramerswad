/**
 * SMS sending. Provider is chosen by SMS_PROVIDER:
 *  - "log"       : prints and logs only (development, tests)
 *  - "alpha"     : Alpha SMS / sms.net.bd   (https://api.sms.net.bd/sendsms)
 *  - "bulksmsbd" : BulkSMSBD                (http://bulksmsbd.net/api/smsapi)
 * Sending never throws: failures are written to SmsLog so staff can see them.
 */
import { db } from "../db";

type Result = { ok: boolean; status: "SENT" | "FAILED" | "LOGGED"; response?: string };

function intl(phone: string) {
  return "88" + phone; // 01XXXXXXXXX -> 8801XXXXXXXXX
}

async function sendAlpha(phone: string, message: string): Promise<Result> {
  const body = new URLSearchParams({ api_key: process.env.SMS_API_KEY ?? "", msg: message, to: intl(phone) });
  if (process.env.SMS_SENDER_ID) body.set("sender_id", process.env.SMS_SENDER_ID);
  const res = await fetch("https://api.sms.net.bd/sendsms", { method: "POST", body, signal: AbortSignal.timeout(10000) });
  const text = await res.text();
  let ok = false;
  try {
    ok = JSON.parse(text).error === 0;
  } catch {}
  return { ok, status: ok ? "SENT" : "FAILED", response: text.slice(0, 500) };
}

async function sendBulkSmsBd(phone: string, message: string): Promise<Result> {
  const qs = new URLSearchParams({
    api_key: process.env.SMS_API_KEY ?? "",
    type: "text",
    number: intl(phone),
    senderid: process.env.SMS_SENDER_ID ?? "",
    message,
  });
  const res = await fetch(`http://bulksmsbd.net/api/smsapi?${qs}`, { signal: AbortSignal.timeout(10000) });
  const text = await res.text();
  let ok = false;
  try {
    ok = Number(JSON.parse(text).response_code) === 202;
  } catch {}
  return { ok, status: ok ? "SENT" : "FAILED", response: text.slice(0, 500) };
}

export async function sendSms(phone: string, message: string, purpose: string): Promise<boolean> {
  const provider = process.env.SMS_PROVIDER || "log";
  let result: Result;
  try {
    if (provider === "alpha") result = await sendAlpha(phone, message);
    else if (provider === "bulksmsbd") result = await sendBulkSmsBd(phone, message);
    else {
      console.info(`[sms:${purpose}] to ${phone}: ${message}`);
      result = { ok: true, status: "LOGGED" };
    }
  } catch (e) {
    result = { ok: false, status: "FAILED", response: String(e).slice(0, 500) };
  }
  try {
    await db.smsLog.create({
      data: { phone, message, purpose, provider, status: result.status, response: result.response },
    });
  } catch (e) {
    console.error("sms log failed", e);
  }
  return result.ok;
}

// Bangla SMS is 70 characters per part: keep these short.
export const smsText = {
  otp: (code: string) => `গ্রামের স্বাদ কোড: ${code}। ৫ মিনিট কার্যকর। কাউকে জানাবেন না।`,
  placed: (no: string, total: string) => `গ্রামের স্বাদ: অর্ডার ${no} পেয়েছি, মোট ${total}। শিগগির ফোনে নিশ্চিত করব।`,
  confirmed: (no: string) => `গ্রামের স্বাদ: অর্ডার ${no} নিশ্চিত হয়েছে। শিগগির পাঠানো হবে।`,
  shipped: (no: string, code: string) => `গ্রামের স্বাদ: অর্ডার ${no} কুরিয়ারে দেওয়া হয়েছে। ট্র্যাকিং: ${code}`,
  delivered: (no: string) => `গ্রামের স্বাদ: অর্ডার ${no} পৌঁছেছে। ধন্যবাদ! কেমন লাগল জানাবেন।`,
};
