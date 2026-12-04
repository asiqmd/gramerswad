import "server-only";
import { timingSafeEqual } from "node:crypto";

/** Constant-time check of `Authorization: Bearer <secret>` (or `?token=` for crons that cannot set headers). */
export function bearerOk(request: Request, secret: string | undefined, allowQuery = false): boolean {
  if (!secret || secret.length < 16) return false;
  const header = request.headers.get("authorization") ?? "";
  let given = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!given && allowQuery) given = new URL(request.url).searchParams.get("token") ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}
