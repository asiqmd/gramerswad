"use server";

import { revalidateTag } from "next/cache";
import { requireStaff } from "@/lib/session";
import { db } from "@/lib/db";
import { bool, int, money, run, str, UserError, type ActionResult } from "@/lib/admin/action";
import { saveSettings, type OtpMode, type StoreSettings } from "@/lib/settings";
import { SETTINGS_TAG } from "@/lib/settings-cache";
import { audit } from "@/lib/audit";
import { normalizePhone } from "@/lib/phone";
import { courier } from "@/lib/courier";

const url = (v: string, field: string) => {
  if (!v) return "";
  if (!/^https:\/\/\S+$/.test(v)) throw new UserError("Links must start with https://", { [field]: "Use https://" });
  return v;
};

export async function saveStoreAction(fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff(["OWNER"]);
    const whatsappRaw = str(fd, "whatsapp");
    const wa = whatsappRaw ? normalizePhone(whatsappRaw) : "";
    if (whatsappRaw && !wa) throw new UserError("WhatsApp must be a BD mobile number.", { whatsapp: "Invalid number" });
    const email = str(fd, "email");
    if (email && !/^\S+@\S+\.\S+$/.test(email)) throw new UserError("Invalid email.", { email: "Invalid" });
    const patch: Partial<StoreSettings> = {
      storeName: str(fd, "storeName") || "গ্রামের স্বাদ",
      companyName: str(fd, "companyName").slice(0, 120),
      tagline: str(fd, "tagline"),
      hotline: str(fd, "hotline"),
      whatsapp: wa ? `88${wa}` : "",
      email,
      address: str(fd, "address"),
      tradeLicense: str(fd, "tradeLicense"),
      tin: str(fd, "tin"),
      dbid: str(fd, "dbid"),
      facebookUrl: url(str(fd, "facebookUrl"), "facebookUrl"),
      messengerUrl: url(str(fd, "messengerUrl"), "messengerUrl"),
      announcement: str(fd, "announcement").slice(0, 160),
    };
    await saveSettings(patch);
    await audit({ staffId: staff.id, action: "settings.store", entity: "Setting", entityId: "store", data: patch });
    revalidateTag(SETTINGS_TAG, { expire: 0 });
    return "Store details saved.";
  });
}

export async function saveCheckoutAction(fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff(["OWNER"]);
    const otpMode = str(fd, "otpMode") as OtpMode;
    if (!["off", "new", "all"].includes(otpMode)) throw new UserError("Pick an OTP option.");
    const maxOrders = int(fd, "maxOrdersPerPhone24h", -1);
    if (maxOrders < 0 || maxOrders > 50) throw new UserError("Orders per phone must be 0–50 (0 = no limit).", { maxOrdersPerPhone24h: "0–50" });
    const patch: Partial<StoreSettings> = {
      otpMode,
      freeDeliveryThreshold: money(fd, "freeDeliveryThreshold") ?? 0,
      minOrderAmount: money(fd, "minOrderAmount") ?? 0,
      maxOrdersPerPhone24h: maxOrders,
      highValueThreshold: money(fd, "highValueThreshold") ?? 0,
      sms: {
        orderPlaced: bool(fd, "sms_orderPlaced"),
        orderConfirmed: bool(fd, "sms_orderConfirmed"),
        orderShipped: bool(fd, "sms_orderShipped"),
        orderDelivered: bool(fd, "sms_orderDelivered"),
      },
    };
    await saveSettings(patch);
    await audit({ staffId: staff.id, action: "settings.checkout", entity: "Setting", entityId: "store", data: patch });
    revalidateTag(SETTINGS_TAG, { expire: 0 });
    return "Checkout settings saved.";
  });
}

export async function addBlockAction(fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff(["OWNER", "MANAGER"]);
    const type = str(fd, "type") === "IP" ? "IP" : "PHONE";
    let value = str(fd, "value");
    if (type === "PHONE") {
      const p = normalizePhone(value);
      if (!p) throw new UserError("Enter a BD mobile number.", { value: "Invalid" });
      value = p;
    } else if (!/^[0-9a-fA-F:.]{3,45}$/.test(value)) throw new UserError("Enter an IP address.", { value: "Invalid" });
    const reason = str(fd, "reason") || null;
    await db.blockEntry.upsert({ where: { type_value: { type, value } }, create: { type, value, reason }, update: { reason } });
    if (type === "PHONE") await db.customer.updateMany({ where: { phone: value }, data: { isBlocked: true, blockReason: reason } });
    await audit({ staffId: staff.id, action: "block.add", entity: "BlockEntry", entityId: value, data: { type, reason } });
    return `${value} blocked.`;
  });
}

export async function removeBlockAction(id: number): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff(["OWNER", "MANAGER"]);
    const b = await db.blockEntry.delete({ where: { id } });
    if (b.type === "PHONE") await db.customer.updateMany({ where: { phone: b.value }, data: { isBlocked: false, blockReason: null } });
    await audit({ staffId: staff.id, action: "block.remove", entity: "BlockEntry", entityId: b.value });
    return `${b.value} unblocked.`;
  });
}

export async function courierBalanceAction(): Promise<ActionResult> {
  return run(async () => {
    await requireStaff(["OWNER"]);
    const p = courier();
    if (!p.balance) throw new UserError("This courier has no balance check.");
    const b = await p.balance();
    return b == null ? "The courier didn't return a balance." : `Courier balance: ৳${b.toLocaleString("en-IN")}`;
  }, { refresh: false });
}
