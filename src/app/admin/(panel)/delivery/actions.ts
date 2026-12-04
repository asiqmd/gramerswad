"use server";

import { revalidateTag } from "next/cache";
import { requireStaff } from "@/lib/session";
import { db } from "@/lib/db";
import { int, money, run, str, UserError, type ActionResult } from "@/lib/admin/action";
import { audit } from "@/lib/audit";

const bump = () => revalidateTag("places", { expire: 0 });

export async function saveZoneAction(id: number, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff(["OWNER", "MANAGER"]);
    const name = str(fd, "name");
    const etaText = str(fd, "etaText");
    if (!name) throw new UserError("Enter the zone name.", { name: "Required" });
    if (!etaText) throw new UserError("Enter the delivery time shown to customers.", { etaText: "Required" });
    const baseFee = money(fd, "baseFee");
    if (baseFee == null) throw new UserError("Enter the delivery fee.", { baseFee: "Required" });
    const baseWeightGrams = int(fd, "baseWeightKg", 1) * 1000;
    if (baseWeightGrams < 500) throw new UserError("Included weight must be at least 1 kg.", { baseWeightKg: "Min 1" });
    const data = { name, etaText, baseFee, baseWeightGrams, extraPerKg: money(fd, "extraPerKg") ?? 0 };
    await db.deliveryZone.update({ where: { id }, data });
    await audit({ staffId: staff.id, action: "zone.update", entity: "DeliveryZone", entityId: id, data });
    bump();
    return `${name} saved. New fees apply to new orders.`;
  });
}

export async function setDistrictZoneAction(districtId: number, zoneId: number | null): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff(["OWNER", "MANAGER"]);
    if (!zoneId) throw new UserError("A district needs a zone.");
    const d = await db.district.update({ where: { id: districtId }, data: { zoneId } });
    await audit({ staffId: staff.id, action: "district.zone", entity: "District", entityId: districtId, data: { zoneId } });
    bump();
    return `${d.name} updated.`;
  }, { refresh: false });
}

export async function setThanaZoneAction(thanaId: number, zoneId: number | null): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff(["OWNER", "MANAGER"]);
    const t = await db.thana.update({ where: { id: thanaId }, data: { zoneId } });
    await audit({ staffId: staff.id, action: "thana.zone", entity: "Thana", entityId: thanaId, data: { zoneId } });
    bump();
    return `${t.name} updated.`;
  }, { refresh: false });
}

export async function addThanaAction(districtId: number, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    await requireStaff(["OWNER", "MANAGER"]);
    const name = str(fd, "name");
    const bnName = str(fd, "bnName");
    if (!name || !bnName) throw new UserError("Enter the English and Bangla names.");
    await db.thana.create({ data: { districtId, name, bnName } });
    bump();
    return `${name} added.`;
  });
}
