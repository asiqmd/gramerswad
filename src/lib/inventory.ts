/**
 * Stock bookkeeping. Every change locks the variant rows (SELECT … FOR UPDATE, in id order to
 * avoid deadlocks) and writes a StockMovement, so stock can never go negative and every number
 * can be traced back to an order or a staff action.
 *
 *   available = stockOnHand − stockReserved
 *   order placed   → reserved +q          (fails if available < q)
 *   order cancelled→ reserved −q
 *   handed to courier → onHand −q, reserved −q
 *   return received → onHand +q
 *
 * Combo variants own no stock: their lines are expanded into component variants.
 */
import { Prisma } from "@/generated/prisma/client";
import type { StockReason } from "@/generated/prisma/enums";
import type { Tx } from "./db";

export type Need = Map<number, number>; // variantId -> quantity

export class OutOfStockError extends Error {
  constructor(
    public variantId: number,
    public available: number,
    public requested: number,
  ) {
    super(`Variant ${variantId}: requested ${requested}, available ${available}`);
    this.name = "OutOfStockError";
  }
}

/** Turn order lines into the physical variants they consume (combos → components). */
export async function expandLines(tx: Tx, lines: { variantId: number; quantity: number }[]): Promise<Need> {
  const need: Need = new Map();
  if (!lines.length) return need;
  const comboItems = await tx.comboItem.findMany({
    where: { comboVariantId: { in: lines.map((l) => l.variantId) } },
  });
  const byCombo = new Map<number, typeof comboItems>();
  for (const ci of comboItems) {
    const list = byCombo.get(ci.comboVariantId) ?? [];
    list.push(ci);
    byCombo.set(ci.comboVariantId, list);
  }
  for (const line of lines) {
    const parts = byCombo.get(line.variantId);
    if (parts?.length) {
      for (const p of parts) add(need, p.componentVariantId, p.quantity * line.quantity);
    } else {
      add(need, line.variantId, line.quantity);
    }
  }
  return need;
}

function add(need: Need, id: number, q: number) {
  need.set(id, (need.get(id) ?? 0) + q);
}

export function diffNeeds(before: Need, after: Need): { release: Need; reserve: Need } {
  const release: Need = new Map();
  const reserve: Need = new Map();
  const ids = new Set([...before.keys(), ...after.keys()]);
  for (const id of ids) {
    const d = (after.get(id) ?? 0) - (before.get(id) ?? 0);
    if (d > 0) reserve.set(id, d);
    if (d < 0) release.set(id, -d);
  }
  return { release, reserve };
}

async function lockVariants(tx: Tx, ids: number[]) {
  if (!ids.length) return;
  const sorted = [...ids].sort((a, b) => a - b);
  await tx.$queryRaw`SELECT id FROM "Variant" WHERE id IN (${Prisma.join(sorted)}) ORDER BY id FOR UPDATE`;
}

type Ctx = { reason: StockReason; orderId?: number | null; staffId?: number | null; note?: string | null };

async function apply(
  tx: Tx,
  need: Need,
  onHandSign: -1 | 0 | 1,
  reservedSign: -1 | 0 | 1,
  ctx: Ctx,
  checkAvailable: boolean,
) {
  const ids = [...need.keys()].filter((id) => (need.get(id) ?? 0) > 0);
  if (!ids.length) return;
  await lockVariants(tx, ids);
  const variants = await tx.variant.findMany({ where: { id: { in: ids } } });
  const byId = new Map(variants.map((v) => [v.id, v]));

  for (const id of ids.sort((a, b) => a - b)) {
    const q = need.get(id)!;
    const v = byId.get(id);
    if (!v) throw new OutOfStockError(id, 0, q);
    if (checkAvailable && v.stockOnHand - v.stockReserved < q) {
      throw new OutOfStockError(id, Math.max(0, v.stockOnHand - v.stockReserved), q);
    }
    const onHandDelta = onHandSign * q;
    // never let reserved drop below zero, even if history was edited by hand
    const reservedDelta = reservedSign < 0 ? -Math.min(q, v.stockReserved) : reservedSign * q;
    const onHandAfter = v.stockOnHand + onHandDelta;
    if (onHandAfter < 0) throw new OutOfStockError(id, v.stockOnHand, q);
    const reservedAfter = v.stockReserved + reservedDelta;
    await tx.variant.update({
      where: { id },
      data: { stockOnHand: onHandAfter, stockReserved: reservedAfter },
    });
    await tx.stockMovement.create({
      data: {
        variantId: id,
        onHandDelta,
        reservedDelta,
        onHandAfter,
        reservedAfter,
        reason: ctx.reason,
        orderId: ctx.orderId ?? null,
        staffId: ctx.staffId ?? null,
        note: ctx.note ?? null,
      },
    });
  }
}

export const reserveStock = (tx: Tx, need: Need, ctx: Omit<Ctx, "reason">) =>
  apply(tx, need, 0, 1, { ...ctx, reason: "ORDER_RESERVE" }, true);

export const releaseStock = (tx: Tx, need: Need, ctx: Omit<Ctx, "reason">) =>
  apply(tx, need, 0, -1, { ...ctx, reason: "ORDER_RELEASE" }, false);

export const shipStock = (tx: Tx, need: Need, ctx: Omit<Ctx, "reason">) =>
  apply(tx, need, -1, -1, { ...ctx, reason: "ORDER_SHIP" }, false);

export const restockReturn = (tx: Tx, need: Need, ctx: Omit<Ctx, "reason">) =>
  apply(tx, need, 1, 0, { ...ctx, reason: "RETURN_RESTOCK" }, false);

/** Manual stock change from the admin. `delta` may be negative; on-hand may not go below reserved. */
export async function adjustStock(
  tx: Tx,
  variantId: number,
  delta: number,
  ctx: { reason: "ADJUSTMENT" | "RESTOCK"; staffId?: number | null; note?: string | null },
) {
  if (!delta) return;
  await lockVariants(tx, [variantId]);
  const v = await tx.variant.findUniqueOrThrow({ where: { id: variantId } });
  const onHandAfter = v.stockOnHand + delta;
  if (onHandAfter < v.stockReserved) {
    throw new Error(
      `Stock can't go below what is reserved for open orders (${v.stockReserved}). Cancel or ship those orders first.`,
    );
  }
  await tx.variant.update({ where: { id: variantId }, data: { stockOnHand: onHandAfter } });
  await tx.stockMovement.create({
    data: {
      variantId,
      onHandDelta: delta,
      reservedDelta: 0,
      onHandAfter,
      reservedAfter: v.stockReserved,
      reason: ctx.reason,
      staffId: ctx.staffId ?? null,
      note: ctx.note ?? null,
    },
  });
}

/** Sellable quantity for display. For combos pass the component list. */
export function availableQty(
  v: { stockOnHand: number; stockReserved: number },
  components?: { quantity: number; componentVariant: { stockOnHand: number; stockReserved: number } }[],
): number {
  if (components && components.length) {
    return Math.max(
      0,
      Math.min(
        ...components.map((c) =>
          Math.floor((c.componentVariant.stockOnHand - c.componentVariant.stockReserved) / c.quantity),
        ),
      ),
    );
  }
  return Math.max(0, v.stockOnHand - v.stockReserved);
}
