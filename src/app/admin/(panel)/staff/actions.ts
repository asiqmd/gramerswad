"use server";

import bcrypt from "bcryptjs";
import { requireStaff } from "@/lib/session";
import { db } from "@/lib/db";
import { bool, run, str, UserError, type ActionResult } from "@/lib/admin/action";
import { audit } from "@/lib/audit";
import type { StaffRole } from "@/generated/prisma/enums";

const ROLES: StaffRole[] = ["OWNER", "MANAGER", "PACKER"];

function checkPassword(pw: string, field = "password") {
  if (pw.length < 10) throw new UserError("Use at least 10 characters.", { [field]: "At least 10 characters" });
  if (pw.length > 128) throw new UserError("Password is too long.", { [field]: "Too long" });
}

async function activeOwners(exceptId?: number) {
  return db.staffUser.count({ where: { role: "OWNER", isActive: true, ...(exceptId ? { id: { not: exceptId } } : {}) } });
}

export async function createStaffAction(fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const me = await requireStaff(["OWNER"]);
    const name = str(fd, "name");
    const email = str(fd, "email").toLowerCase();
    const role = str(fd, "role") as StaffRole;
    const password = String(fd.get("password") ?? "");
    if (name.length < 2) throw new UserError("Enter the name.", { name: "Required" });
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new UserError("Enter a valid email.", { email: "Invalid" });
    if (!ROLES.includes(role)) throw new UserError("Pick a role.");
    checkPassword(password);
    if (await db.staffUser.findUnique({ where: { email } })) throw new UserError("That email already has an account.", { email: "In use" });
    const s = await db.staffUser.create({ data: { name, email, role, passwordHash: await bcrypt.hash(password, 11) } });
    await audit({ staffId: me.id, action: "staff.create", entity: "StaffUser", entityId: s.id, data: { email, role } });
    return `${name} can now sign in. Share the password privately.`;
  });
}

export async function updateStaffAction(id: number, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const me = await requireStaff(["OWNER"]);
    const role = str(fd, "role") as StaffRole;
    const isActive = bool(fd, "isActive");
    const name = str(fd, "name");
    if (!ROLES.includes(role)) throw new UserError("Pick a role.");
    if (name.length < 2) throw new UserError("Enter the name.", { name: "Required" });
    const target = await db.staffUser.findUniqueOrThrow({ where: { id } });
    if (target.role === "OWNER" && (role !== "OWNER" || !isActive) && (await activeOwners(id)) === 0) {
      throw new UserError("Keep at least one active owner.");
    }
    if (id === me.id && !isActive) throw new UserError("You can't disable your own account.");
    await db.staffUser.update({ where: { id }, data: { role, isActive, name } });
    const pw = String(fd.get("newPassword") ?? "");
    if (pw) {
      checkPassword(pw, "newPassword");
      await db.staffUser.update({ where: { id }, data: { passwordHash: await bcrypt.hash(pw, 11) } });
    }
    await audit({ staffId: me.id, action: "staff.update", entity: "StaffUser", entityId: id, data: { role, isActive, passwordReset: !!pw } });
    return `${name} updated.`;
  });
}

export async function changeOwnPasswordAction(fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const me = await requireStaff();
    const current = String(fd.get("current") ?? "");
    const next = String(fd.get("next") ?? "");
    const again = String(fd.get("again") ?? "");
    const row = await db.staffUser.findUniqueOrThrow({ where: { id: me.id } });
    if (!(await bcrypt.compare(current, row.passwordHash))) throw new UserError("Current password is wrong.", { current: "Wrong password" });
    checkPassword(next, "next");
    if (next !== again) throw new UserError("The new passwords don't match.", { again: "Doesn't match" });
    await db.staffUser.update({ where: { id: me.id }, data: { passwordHash: await bcrypt.hash(next, 11) } });
    await audit({ staffId: me.id, action: "staff.password", entity: "StaffUser", entityId: me.id });
    return "Password changed.";
  }, { refresh: false });
}
