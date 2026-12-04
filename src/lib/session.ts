/**
 * Signed cookie sessions (HS256 JWT via jose).
 *  gs_c  customer: phone verified by OTP (30 days)
 *  gs_a  staff: staff id + session version (12 hours)
 *  gs_o  order numbers placed from this browser, so the thank-you page can show full details
 */
import "server-only";
import { cookies } from "next/headers";
import { jwtVerify, SignJWT } from "jose";
import { redirect } from "next/navigation";
import type { StaffRole } from "@/generated/prisma/enums";
import { db } from "./db";

const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set to at least 32 characters");
  return new TextEncoder().encode(s);
};

const secure = () => process.env.NODE_ENV === "production" && !(process.env.SITE_URL ?? "").startsWith("http://");

async function sign(payload: Record<string, unknown>, maxAgeSec: number) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + maxAgeSec)
    .sign(secret());
}

async function verify<T>(token: string | undefined): Promise<T | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    return payload as T;
  } catch {
    return null;
  }
}

async function setCookie(name: string, value: string, maxAgeSec: number) {
  (await cookies()).set(name, value, { httpOnly: true, sameSite: "lax", secure: secure(), path: "/", maxAge: maxAgeSec });
}

// ───────────── customer ─────────────

const CUSTOMER_AGE = 30 * 24 * 3600;

export async function getCustomerPhone(): Promise<string | null> {
  const p = await verify<{ phone: string }>((await cookies()).get("gs_c")?.value);
  return p?.phone ?? null;
}

export async function setCustomerPhone(phone: string) {
  await setCookie("gs_c", await sign({ phone }, CUSTOMER_AGE), CUSTOMER_AGE);
}

export async function clearCustomer() {
  (await cookies()).delete("gs_c");
}

// ───────────── orders placed on this device ─────────────

export async function getDeviceOrders(): Promise<string[]> {
  const p = await verify<{ n: string[] }>((await cookies()).get("gs_o")?.value);
  return p?.n ?? [];
}

export async function rememberOrder(number: string) {
  const list = [number, ...(await getDeviceOrders()).filter((n) => n !== number)].slice(0, 10);
  await setCookie("gs_o", await sign({ n: list }, CUSTOMER_AGE), CUSTOMER_AGE);
}

// ───────────── staff ─────────────

const STAFF_AGE = 12 * 3600;

export async function startStaffSession(staffId: number) {
  await setCookie("gs_a", await sign({ sid: staffId }, STAFF_AGE), STAFF_AGE);
}

export async function endStaffSession() {
  (await cookies()).delete("gs_a");
}

export type StaffSession = { id: number; name: string; email: string; role: StaffRole };

export async function getStaff(): Promise<StaffSession | null> {
  const p = await verify<{ sid: number; iat: number }>((await cookies()).get("gs_a")?.value);
  if (!p?.sid) return null;
  const s = await db.staffUser.findUnique({ where: { id: p.sid }, select: { id: true, name: true, email: true, role: true, isActive: true } });
  if (!s || !s.isActive) return null;
  return { id: s.id, name: s.name, email: s.email, role: s.role };
}

/** For admin pages and actions. Redirects to login when signed out; throws on a role mismatch. */
export async function requireStaff(roles?: StaffRole[]): Promise<StaffSession> {
  const s = await getStaff();
  if (!s) redirect("/admin/login");
  if (roles && !roles.includes(s.role)) throw new Error("You don't have permission to do this.");
  return s;
}

export const can = {
  manageCatalog: (r: StaffRole) => r === "OWNER" || r === "MANAGER",
  manageSettings: (r: StaffRole) => r === "OWNER",
  manageStaff: (r: StaffRole) => r === "OWNER",
  viewReports: (r: StaffRole) => r === "OWNER" || r === "MANAGER",
  manageOrders: (_r: StaffRole) => true,
};
