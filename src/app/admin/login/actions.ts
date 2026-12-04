"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { endStaffSession, startStaffSession } from "@/lib/session";
import { clientIp, hit } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";

export type LoginState = { error?: string; email?: string } | null;

// a real bcrypt hash so unknown emails take as long as wrong passwords
const DUMMY = "$2b$10$4ItrdFS3du21ayVx0qCEK.3M.jUwV58cCMi.hNBwtSnBdCeBQCx6O";

function safeNext(v: FormDataEntryValue | null): string {
  const s = typeof v === "string" ? v : "";
  return s.startsWith("/admin") && !s.startsWith("//") && !s.startsWith("/admin/login") ? s : "/admin";
}

export async function staffLogin(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const ip = await clientIp();
  if (!email || !password) return { error: "Enter your email and password.", email };
  if (!hit(`admin-login-ip:${ip}`, 20, 900).ok || !hit(`admin-login:${email}`, 8, 900).ok) {
    return { error: "Too many attempts. Wait 15 minutes and try again.", email };
  }
  const staff = await db.staffUser.findUnique({ where: { email } });
  const ok = await bcrypt.compare(password, staff?.passwordHash ?? DUMMY);
  if (!staff || !ok || !staff.isActive) {
    await audit({ action: "staff.login_failed", entity: "StaffUser", entityId: staff?.id, data: { email }, ip });
    return { error: staff && ok && !staff.isActive ? "This account is disabled. Ask the owner." : "Wrong email or password.", email };
  }
  await startStaffSession(staff.id);
  await db.staffUser.update({ where: { id: staff.id }, data: { lastLoginAt: new Date() } });
  await audit({ staffId: staff.id, action: "staff.login", entity: "StaffUser", entityId: staff.id, ip });
  redirect(safeNext(form.get("next")));
}

export async function staffLogout() {
  await endStaffSession();
  redirect("/admin/login");
}
