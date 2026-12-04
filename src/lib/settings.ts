import { db } from "./db";

export type OtpMode = "off" | "new" | "all";

export type StoreSettings = {
  storeName: string;
  companyName: string; // legal business name, for the copyright line, invoices and the contact page
  tagline: string;
  hotline: string;
  whatsapp: string; // 8801XXXXXXXXX for wa.me
  email: string;
  address: string;
  tradeLicense: string;
  tin: string;
  dbid: string;
  facebookUrl: string;
  messengerUrl: string;
  announcement: string;
  freeDeliveryThreshold: number; // paisa, 0 = off
  otpMode: OtpMode;
  maxOrdersPerPhone24h: number;
  highValueThreshold: number; // paisa; orders above get a risk flag
  minOrderAmount: number; // paisa
  sms: {
    orderPlaced: boolean;
    orderConfirmed: boolean;
    orderShipped: boolean;
    orderDelivered: boolean;
  };
};

export const DEFAULT_SETTINGS: StoreSettings = {
  storeName: "গ্রামের স্বাদ",
  companyName: "Gramer Swad Agro",
  tagline: "গ্রামের স্বাদ, গ্রামের দামে",
  hotline: "",
  whatsapp: "",
  email: "",
  address: "Baneswar Bazar, Puthia, Rajshahi",
  tradeLicense: "",
  tin: "",
  dbid: "",
  facebookUrl: "",
  messengerUrl: "",
  announcement: "গ্রামের স্বাদ, গ্রামের দামে · সারা দেশে ক্যাশ অন ডেলিভারি",
  freeDeliveryThreshold: 0,
  otpMode: "new",
  maxOrdersPerPhone24h: 3,
  highValueThreshold: 1000000,
  minOrderAmount: 0,
  sms: { orderPlaced: true, orderConfirmed: true, orderShipped: true, orderDelivered: false },
};

const KEY = "store";

export async function getSettings(): Promise<StoreSettings> {
  const row = await db.setting.findUnique({ where: { key: KEY } });
  const v = (row?.value ?? {}) as Partial<StoreSettings>;
  return { ...DEFAULT_SETTINGS, ...v, sms: { ...DEFAULT_SETTINGS.sms, ...(v.sms ?? {}) } };
}

export async function saveSettings(patch: Partial<StoreSettings>): Promise<StoreSettings> {
  const current = await getSettings();
  const next = { ...current, ...patch, sms: { ...current.sms, ...(patch.sms ?? {}) } };
  await db.setting.upsert({ where: { key: KEY }, create: { key: KEY, value: next }, update: { value: next } });
  return next;
}
