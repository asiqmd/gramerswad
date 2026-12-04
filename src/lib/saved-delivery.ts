import "server-only";
import { db } from "@/lib/db";
import { getCustomerPhone } from "@/lib/session";

export type SavedDelivery = { name: string; phone: string; districtId: number; thanaId: number | null; addressLine: string } | null;

/** A returning, verified customer gets their last delivery details filled in. */
export async function getSavedDelivery(): Promise<SavedDelivery> {
  const phone = await getCustomerPhone();
  if (!phone) return null;
  const last = await db.order.findFirst({
    where: { customerPhone: phone },
    orderBy: { createdAt: "desc" },
    select: { customerName: true, districtId: true, thanaId: true, addressLine: true },
  });
  return last ? { name: last.customerName, phone, districtId: last.districtId, thanaId: last.thanaId, addressLine: last.addressLine } : null;
}
