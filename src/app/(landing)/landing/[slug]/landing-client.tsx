"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Clock } from "lucide-react";
import { bnDigits } from "@/lib/bn";
import { taka } from "@/lib/money";

const pad = (n: number) => bnDigits(String(n).padStart(2, "0"));

/** Real offer countdown (the end time is set in admin). Disappears when the offer ends. */
export function Countdown({ endsAt }: { endsAt: string }) {
  const end = new Date(endsAt).getTime();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const first = setTimeout(() => setNow(Date.now()), 0);
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  if (now == null) return <div className="mt-3 h-[52px]" aria-hidden />;
  const left = Math.max(0, Math.floor((end - now) / 1000));
  if (left <= 0) return null;
  const parts = [
    { v: Math.floor(left / 86400), l: "দিন" },
    { v: Math.floor((left % 86400) / 3600), l: "ঘণ্টা" },
    { v: Math.floor((left % 3600) / 60), l: "মিনিট" },
    { v: left % 60, l: "সেকেন্ড" },
  ];
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-green-50 px-3 py-2" role="timer" aria-live="off">
      <span className="flex items-center gap-1.5 text-sm font-semibold text-green">
        <Clock className="size-4" aria-hidden /> অফার শেষ হবে
      </span>
      <span className="flex gap-1.5">
        {parts.map((p) => (
          <span key={p.l} className="min-w-11 rounded-md bg-white px-1.5 py-0.5 text-center shadow-sm">
            <span className="block text-lg leading-tight font-extrabold tabular-nums">{pad(p.v)}</span>
            <span className="block text-[10px] text-muted">{p.l}</span>
          </span>
        ))}
      </span>
    </div>
  );
}

/** Phone-only bar that brings the order form back into view while the form is off screen. */
export function MobileOrderBar({ price, ctaText, disabled }: { price: number; ctaText: string; disabled: boolean }) {
  const [formVisible, setFormVisible] = useState(true);
  useEffect(() => {
    const el = document.getElementById("order");
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setFormVisible(e.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  if (disabled) return null;
  return (
    <div
      className={`fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white px-3 pt-2 pb-[max(10px,env(safe-area-inset-bottom))] shadow-pop transition-transform duration-200 lg:hidden ${formVisible ? "translate-y-full" : "translate-y-0"}`}
      aria-hidden={formVisible}
    >
      <a
        href="#order"
        tabIndex={formVisible ? -1 : 0}
        onClick={() => setTimeout(() => document.querySelector<HTMLInputElement>('#order input[name="name"]')?.focus({ preventScroll: true }), 500)}
        className="btn-orange w-full py-3.5 text-base"
      >
        {ctaText} — {taka(price)}
      </a>
    </div>
  );
}

/**
 * Desktop: keeps the order form beside the content while scrolling. When the form is taller than
 * the window it pins by its bottom edge instead, so the order button stays on screen.
 */
export function StickyAside({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(80);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => setTop(Math.min(80, window.innerHeight - el.offsetHeight - 16));
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, []);
  return (
    <div ref={ref} className="lg:sticky" style={{ top }}>
      {children}
    </div>
  );
}
