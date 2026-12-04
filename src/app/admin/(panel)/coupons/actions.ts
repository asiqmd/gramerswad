"use server";

import { requireStaff } from "@/lib/session";
import { db } from "@/lib/db";
import { bool, money, optInt, optStr, run, str, UserError, type ActionResult } from "@/lib/admin/action";
import { audit } from "@/lib/audit";

function dhakaDate(v: string, end = false): Date | null {
  if (!v) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new UserError("Invalid date.");
  return new Date(`${v}T${end ? "23:59:59.999" : "00:00:00"}+06:00`);
}

export async function saveCouponAction(id: number | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff(["OWNER", "MANAGER"]);
    const code = str(fd, "code").toUpperCase().replace(/\s+/g, "");
    if (!/^[A-Z0-9_-]{3,30}$/.test(code)) throw new UserError("Code: 3–30 letters or numbers, no spaces.", { code: "Invalid" });
    const type = str(fd, "type") as "FIXED" | "PERCENT" | "FREE_DELIVERY";
    if (!["FIXED", "PERCENT", "FREE_DELIVERY"].includes(type)) throw new UserError("Pick a type.");
    let value = 0;
    if (type === "FIXED") {
      value = money(fd, "amount") ?? 0;
      if (value <= 0) throw new UserError("Enter the discount amount.", { amount: "Required" });
    }
    if (type === "PERCENT") {
      value = optInt(fd, "percent") ?? 0;
      if (value < 1 || value > 90) throw new UserError("Percent must be 1–90.", { percent: "1–90" });
    }
    const startsAt = dhakaDate(str(fd, "startsAt"));
    const endsAt = dhakaDate(str(fd, "endsAt"), true);
    if (startsAt && endsAt && endsAt < startsAt) throw new UserError("End date is before the start date.", { endsAt: "Invalid" });
    const clash = await db.coupon.findFirst({ where: { code, ...(id ? { id: { not: id } } : {}) } });
    if (clash) throw new UserError(`${code} already exists.`, { code: "In use" });
    const data = {
      code,
      type,
      value,
      minSubtotal: money(fd, "minSubtotal") ?? 0,
      maxDiscount: type === "PERCENT" ? money(fd, "maxDiscount") : null,
      usageLimit: optInt(fd, "usageLimit"),
      perCustomerLimit: optInt(fd, "perCustomerLimit"),
      startsAt,
      endsAt,
      isActive: bool(fd, "isActive"),
      description: optStr(fd, "description"),
    };
    const c = id ? await db.coupon.update({ where: { id }, data }) : await db.coupon.create({ data });
    await audit({ staffId: staff.id, action: id ? "coupon.update" : "coupon.create", entity: "Coupon", entityId: c.id, data: { code } });
    return id ? `${code} saved.` : `${code} created.`;
  });
}

export async function toggleCouponAction(id: number): Promise<ActionResult> {
  return run(async () => {
    await requireStaff(["OWNER", "MANAGER"]);
    const c = await db.coupon.findUniqueOrThrow({ where: { id } });
    await db.coupon.update({ where: { id }, data: { isActive: !c.isActive } });
    return c.isActive ? `${c.code} turned off.` : `${c.code} turned on.`;
  });
}

export async function deleteCouponAction(id: number): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff(["OWNER", "MANAGER"]);
    const c = await db.coupon.findUniqueOrThrow({ where: { id }, include: { _count: { select: { orders: true } } } });
    if (c._count.orders) {
      await db.coupon.update({ where: { id }, data: { isActive: false } });
      return `${c.code} was used on orders, so it was turned off instead of deleted.`;
    }
    await db.coupon.delete({ where: { id } });
    await audit({ staffId: staff.id, action: "coupon.delete", entity: "Coupon", entityId: id, data: { code: c.code } });
    return `${c.code} deleted.`;
  });
}
