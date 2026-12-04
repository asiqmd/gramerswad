/**
 * Fixed-window rate limiter kept in memory. The shop runs as a single container on the VPS,
 * so this is enough; if it ever runs on several instances, move this to Postgres or Redis.
 */
import "server-only";
import { headers } from "next/headers";

const g = globalThis as unknown as { __rl?: Map<string, { count: number; reset: number }> };
const buckets = (g.__rl ??= new Map());

export function hit(key: string, limit: number, windowSec: number): { ok: boolean; retryAfter: number } {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset <= now) {
    buckets.set(key, { count: 1, reset: now + windowSec * 1000 });
    if (buckets.size > 50000) for (const [k, v] of buckets) if (v.reset <= now) buckets.delete(k);
    return { ok: true, retryAfter: 0 };
  }
  b.count++;
  return { ok: b.count <= limit, retryAfter: Math.ceil((b.reset - now) / 1000) };
}

/** Client IP as seen by Caddy (X-Forwarded-For first hop), falling back to X-Real-IP. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  // Caddy sets X-Real-IP to the connecting client (deploy/Caddyfile); it cannot be spoofed by the visitor.
  const real = h.get("x-real-ip");
  if (real) return real.trim();
  const xff = h.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return "0.0.0.0";
}

export async function userAgent(): Promise<string> {
  return (await headers()).get("user-agent")?.slice(0, 300) ?? "";
}
