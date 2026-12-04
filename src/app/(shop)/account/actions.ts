"use server";

import { redirect } from "next/navigation";
import { normalizePhone } from "@/lib/phone";
import { issueOtp, OTP_MESSAGES, verifyOtp } from "@/lib/otp";
import { clearCustomer, setCustomerPhone } from "@/lib/session";
import { clientIp, hit } from "@/lib/rate-limit";
import { db } from "@/lib/db";

export type LoginState = { step: "phone" | "code"; phone?: string; message?: string; error?: string; devCode?: string } | null;

export async function loginAction(prev: LoginState, form: FormData): Promise<LoginState> {
  const ip = await clientIp();
  const code = String(form.get("code") ?? "").trim();
  const phone = normalizePhone(String(form.get("phone") ?? prev?.phone ?? ""));
  if (!phone) return { step: "phone", error: "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)" };

  if (!code || form.get("resend")) {
    if (!hit(`login-ip:${ip}`, 15, 3600).ok) return { step: "phone", phone, error: OTP_MESSAGES.LIMIT };
    const r = await issueOtp(phone, "LOGIN", ip);
    if (!r.ok) return { step: prev?.step === "code" ? "code" : "phone", phone, error: OTP_MESSAGES[r.reason] };
    return { step: "code", phone, message: `${phone} নম্বরে একটি কোড পাঠানো হয়েছে।`, devCode: r.devCode };
  }

  const v = await verifyOtp(phone, "LOGIN", code);
  if (v !== "OK") return { step: "code", phone, error: OTP_MESSAGES[v], devCode: prev?.devCode };
  await setCustomerPhone(phone);
  await db.customer.updateMany({ where: { phone, phoneVerifiedAt: null }, data: { phoneVerifiedAt: new Date() } });
  redirect("/account");
}

export async function logoutAction() {
  await clearCustomer();
  redirect("/account");
}
