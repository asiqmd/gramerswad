"use server";

import { revalidateTag } from "next/cache";
import { requireStaff } from "@/lib/session";
import { db } from "@/lib/db";
import { int, run, str, UserError, type ActionResult } from "@/lib/admin/action";
import { adjustStock } from "@/lib/inventory";
import { CATALOG_TAG } from "@/lib/catalog";

export async function adjustStockAction(variantId: number, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const staff = await requireStaff();
    const mode = str(fd, "mode"); // restock | remove | set
    const qty = int(fd, "quantity", NaN);
    const note = str(fd, "note");
    if (!Number.isInteger(qty) || qty < 0 || qty > 100000) throw new UserError("Enter a whole number.", { quantity: "Invalid" });
    if (mode !== "restock" && !note) throw new UserError("Say why the stock is changing (e.g. damaged, recount).", { note: "Required" });
    const msg = await db.$transaction(async (tx) => {
      const v = await tx.variant.findUniqueOrThrow({ where: { id: variantId }, include: { product: { select: { name: true } } } });
      let delta = 0;
      if (mode === "restock") delta = qty;
      else if (mode === "remove") delta = -qty;
      else if (mode === "set") delta = qty - v.stockOnHand;
      else throw new UserError("Pick what to do.");
      if (!delta) throw new UserError("Nothing to change.");
      await adjustStock(tx, variantId, delta, { reason: mode === "restock" ? "RESTOCK" : "ADJUSTMENT", staffId: staff.id, note: note || null });
      return `${v.product.name} (${v.label}): ${delta > 0 ? "+" : ""}${delta}, now ${v.stockOnHand + delta} on hand.`;
    });
    revalidateTag(CATALOG_TAG, "max");
    return msg;
  });
}

export async function setThresholdAction(variantId: number, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    await requireStaff(["OWNER", "MANAGER"]);
    const n = int(fd, "threshold", -1);
    if (n < 0) throw new UserError("Enter a number.");
    await db.variant.update({ where: { id: variantId }, data: { lowStockThreshold: n } });
    return "Low-stock level saved.";
  });
}
