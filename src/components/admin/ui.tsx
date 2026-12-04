import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { OrderStatus } from "@/generated/prisma/enums";
import { STATUS_LABEL_EN, STATUS_TONE } from "@/lib/order-status";

export function PageHeader({ title, subtitle, actions, back }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-5">
      {back && (
        <Link href={back.href} className="mb-2 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
          <ChevronLeft className="size-4" /> {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{title}</h1>
          {subtitle && <div className="mt-0.5 text-sm text-muted">{subtitle}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function StatusPill({ status, className = "" }: { status: OrderStatus; className?: string }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${STATUS_TONE[status]} ${className}`}>{STATUS_LABEL_EN[status]}</span>;
}

export function Pill({ children, tone = "stone" }: { children: ReactNode; tone?: "stone" | "green" | "red" | "amber" | "sky" | "violet" }) {
  const tones = {
    stone: "bg-stone-100 text-stone-800",
    green: "bg-emerald-100 text-emerald-900",
    red: "bg-red-100 text-red-900",
    amber: "bg-amber-100 text-amber-900",
    sky: "bg-sky-100 text-sky-900",
    violet: "bg-violet-100 text-violet-900",
  };
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${tones[tone]}`}>{children}</span>;
}

export function Panel({ title, actions, children, className = "", bodyClass = "p-4" }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={`rounded-xl border border-line bg-white ${className}`}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
          {title && <h2 className="text-sm font-semibold">{title}</h2>}
          {actions}
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

export function Empty({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
      {icon && <div className="text-kraft">{icon}</div>}
      <p className="font-medium">{title}</p>
      {children && <div className="text-sm text-muted">{children}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, href, tone }: { label: string; value: ReactNode; hint?: ReactNode; href?: string; tone?: "warn" | "good" }) {
  const body = (
    <>
      <p className="text-xs font-medium text-muted uppercase">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${tone === "warn" ? "text-orange-dark" : tone === "good" ? "text-green" : ""}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </>
  );
  const cls = "block rounded-xl border border-line bg-white p-4";
  return href ? (
    <Link href={href} className={`${cls} transition hover:border-green`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Builds hrefs that keep the current filters. */
export function withParams(base: string, params: Record<string, string | number | undefined | null>, patch: Record<string, string | number | undefined | null>) {
  const merged = { ...params, ...patch };
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(merged)) if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
  const s = qs.toString();
  return s ? `${base}?${s}` : base;
}

export function Pagination({ base, params, page, pages, total }: { base: string; params: Record<string, string | undefined>; page: number; pages: number; total: number }) {
  if (pages <= 1) return <p className="px-4 py-3 text-xs text-muted">{total} result{total === 1 ? "" : "s"}</p>;
  return (
    <nav className="flex items-center justify-between gap-2 px-4 py-3 text-sm" aria-label="Pagination">
      <span className="text-xs text-muted">
        Page {page} of {pages} · {total} results
      </span>
      <div className="flex gap-1">
        {page > 1 ? (
          <Link className="btn-ghost px-2 py-1" href={withParams(base, params, { page: page - 1 })} aria-label="Previous page">
            <ChevronLeft className="size-4" />
          </Link>
        ) : null}
        {page < pages ? (
          <Link className="btn-ghost px-2 py-1" href={withParams(base, params, { page: page + 1 })} aria-label="Next page">
            <ChevronRight className="size-4" />
          </Link>
        ) : null}
      </div>
    </nav>
  );
}

export function Table({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className={`w-full text-left text-sm [&_td]:px-3 [&_td]:py-2.5 [&_th]:px-3 [&_th]:py-2 [&_th]:text-xs [&_th]:font-medium [&_th]:text-muted [&_thead]:border-b [&_thead]:border-line [&_tbody_tr]:border-b [&_tbody_tr]:border-line/70 [&_tbody_tr:last-child]:border-0 ${className}`}>
        {children}
      </table>
    </div>
  );
}

export const fmtDate = (d: Date | null | undefined, withTime = true) =>
  d
    ? d.toLocaleString("en-GB", {
        timeZone: "Asia/Dhaka",
        day: "numeric",
        month: "short",
        ...(withTime ? { hour: "numeric", minute: "2-digit", hour12: true } : { year: "numeric" }),
      })
    : "—";

export function ago(d: Date): string {
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

export const SEARCH_PARAM = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
