import "server-only";
import { unstable_rethrow } from "next/navigation";
import { refresh } from "next/cache";
import { CheckoutError, OrderActionError } from "@/lib/order-service";
import { OutOfStockError } from "@/lib/inventory";
import { CourierError } from "@/lib/courier/types";
import { Prisma } from "@/generated/prisma/client";

export type ActionResult<T = undefined> = { ok: true; message: string; data?: T } | { ok: false; message: string; fieldErrors?: Record<string, string> };

export class UserError extends Error {
  constructor(
    message: string,
    public fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.name = "UserError";
  }
}

/** Errors whose message is safe and useful to show to staff. */
function friendly(e: unknown): { message: string; fieldErrors?: Record<string, string> } {
  if (e instanceof UserError) return { message: e.message, fieldErrors: e.fieldErrors };
  if (e instanceof OrderActionError || e instanceof CourierError) return { message: e.message };
  if (e instanceof CheckoutError) return { message: e.message };
  if (e instanceof OutOfStockError) return { message: `Not enough stock (only ${e.available} available).` };
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === "P2002") return { message: `That ${String((e.meta?.target as string[] | undefined)?.join(", ") ?? "value")} is already used.` };
    if (e.code === "P2003") return { message: "This record is still used elsewhere, so it can't be removed." };
    if (e.code === "P2025") return { message: "The record no longer exists. Reload the page." };
  }
  if (e instanceof Error && e.message.startsWith("Stock can't go below")) return { message: e.message };
  if (e instanceof Error && e.message === "You don't have permission to do this.") return { message: e.message };
  console.error("[admin action]", e);
  return { message: "Something went wrong. Please try again." };
}

/**
 * Runs an admin mutation: returns { ok, message } instead of throwing, keeps Next's redirect /
 * notFound signals working, and refreshes the current page so tables show the new state.
 */
export async function run<T = undefined>(fn: () => Promise<string | { message: string; data?: T }>, opts: { refresh?: boolean } = {}): Promise<ActionResult<T>> {
  try {
    const r = await fn();
    if (opts.refresh !== false) refresh();
    return typeof r === "string" ? { ok: true, message: r } : { ok: true, message: r.message, data: r.data };
  } catch (e) {
    unstable_rethrow(e);
    return { ok: false, ...friendly(e) };
  }
}

// ── form helpers ──
export const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
export const optStr = (f: FormData, k: string) => str(f, k) || null;
export const bool = (f: FormData, k: string) => f.get(k) === "on" || f.get(k) === "true" || f.get(k) === "1";
export const int = (f: FormData, k: string, fallback = 0) => {
  const n = Number.parseInt(str(f, k), 10);
  return Number.isFinite(n) ? n : fallback;
};
export const optInt = (f: FormData, k: string) => {
  const v = str(f, k);
  if (!v) return null;
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : null;
};
/** "1,250.50" -> 125050 paisa; empty -> null */
export const money = (f: FormData, k: string): number | null => {
  const v = str(f, k).replace(/,/g, "");
  if (!v) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new UserError(`Enter a valid amount for ${k}.`, { [k]: "Invalid amount" });
  return Math.round(n * 100);
};
export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
}
