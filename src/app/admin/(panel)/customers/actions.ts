"use server";

import { requireStaff } from "@/lib/session";
import { db } from "@/lib/db";
import { optStr, run, str, UserError, type ActionResult } from "@/lib/admin/action";
import { audit } from "@/lib/audit";

export async function saveCustomerNotesAction(id: number, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff();
    const name = str(fd, "name");
    if (name.length < 2) throw new UserError("Enter the name.", { name: "Required" });
    const email = optStr(fd, "email");
    if (email && !/^\S+@\S+\.\S+$/.test(email)) throw new UserError("Invalid email.", { email: "Invalid" });
    await db.customer.update({ where: { id }, data: { name, email, notes: optStr(fd, "notes") } });
    await audit({ staffId: staff.id, action: "customer.update", entity: "Customer", entityId: id });
    return "Customer saved.";
  });
}

export async function setBlockedAction(id: number, blocked: boolean, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff(["OWNER", "MANAGER"]);
    const c = await db.customer.findUniqueOrThrow({ where: { id } });
    const reason = str(fd, "reason") || null;
    if (blocked && !reason) throw new UserError("Give a reason.", { reason: "Required" });
    await db.$transaction([
      db.customer.update({ where: { id }, data: { isBlocked: blocked, blockReason: blocked ? reason : null } }),
      blocked
        ? db.blockEntry.upsert({ where: { type_value: { type: "PHONE", value: c.phone } }, create: { type: "PHONE", value: c.phone, reason }, update: { reason } })
        : db.blockEntry.deleteMany({ where: { type: "PHONE", value: c.phone } }),
    ]);
    await audit({ staffId: staff.id, action: blocked ? "customer.block" : "customer.unblock", entity: "Customer", entityId: id, data: { reason } });
    return blocked ? `${c.phone} blocked from online COD orders.` : `${c.phone} unblocked.`;
  });
}
