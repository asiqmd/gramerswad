"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { Info, ShoppingBag, Trash, Truck, X } from "lucide-react";
import { cartCount, cartSubtotal, useCart, useHydrated } from "./cart-store";
import { useCartSync } from "./use-cart-sync";
import { Qty } from "./qty";
import { useAddToCart } from "./add-to-cart";
import { taka } from "@/lib/money";
import { bnDigits } from "@/lib/bn";

export function CartDrawer({ freeDeliveryThreshold }: { freeDeliveryThreshold: number }) {
  const open = useCart((s) => s.open);
  const close = useCart((s) => s.closeCart);
  const lines = useCart((s) => s.lines);
  const setQty = useCart((s) => s.setQty);
  const remove = useCart((s) => s.remove);
  const hydrated = useHydrated();
  const { notices, suggestions } = useCartSync(open);
  const addToCart = useAddToCart();
  const pathname = usePathname();
  const panel = useRef<HTMLDivElement>(null);

  // close on route change and on Escape; lock page scroll while open
  useEffect(() => close(), [pathname, close]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, close]);

  if (!open || !hydrated) return null;
  const subtotal = cartSubtotal(lines);
  const count = cartCount(lines);
  const blocked = lines.some((l) => l.max <= 0);
  const toFree = freeDeliveryThreshold > 0 ? freeDeliveryThreshold - subtotal : 0;

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby="cart-title">
      <button className="animate-fade absolute inset-0 bg-ink/45" onClick={close} aria-label="কার্ট বন্ধ করুন" tabIndex={-1} />
      <div ref={panel} tabIndex={-1} className="animate-drawer absolute top-0 right-0 flex h-full w-full max-w-md flex-col bg-paper shadow-pop outline-none">
        <div className="flex items-center justify-between border-b border-line bg-white px-4 py-3">
          <h2 id="cart-title" className="flex items-center gap-2 text-lg font-bold">
            <ShoppingBag className="size-5 text-green" aria-hidden /> আপনার কার্ট
            {count > 0 && <span className="text-sm font-normal text-muted">({bnDigits(count)}টি পণ্য)</span>}
          </h2>
          <button onClick={close} className="btn-ghost -mr-2 p-2" aria-label="বন্ধ করুন">
            <X className="size-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {freeDeliveryThreshold > 0 && lines.length > 0 && (
            <div className="border-b border-line bg-green-50 px-4 py-2.5 text-sm text-green">
              <div className="flex items-center gap-2">
                <Truck className="size-4 shrink-0" aria-hidden />
                {toFree > 0 ? (
                  <span>
                    আর <b>{taka(toFree)}</b> কিনলেই ফ্রি ডেলিভারি
                  </span>
                ) : (
                  <span className="font-semibold">আপনি ফ্রি ডেলিভারি পাচ্ছেন!</span>
                )}
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white">
                <div className="h-full rounded-full bg-green transition-all" style={{ width: `${Math.min(100, (subtotal / freeDeliveryThreshold) * 100)}%` }} />
              </div>
            </div>
          )}

          {notices.length > 0 && (
            <ul className="space-y-1 border-b border-line bg-orange-50 px-4 py-2.5 text-sm text-orange-dark" role="status">
              {notices.map((n) => (
                <li key={n} className="flex gap-2">
                  <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> {n}
                </li>
              ))}
            </ul>
          )}

          {lines.length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
              <ShoppingBag className="size-12 text-kraft" aria-hidden />
              <p className="text-lg font-semibold">কার্ট খালি</p>
              <p className="text-sm text-muted">পছন্দের পণ্য কার্টে যোগ করুন।</p>
              <Link href="/collections/all" className="btn-green mt-2" onClick={close}>
                কেনাকাটা শুরু করুন
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-line bg-white">
              {lines.map((l) => (
                <li key={l.variantId} className="flex gap-3 px-4 py-3">
                  <Link href={`/products/${l.slug}`} className="relative size-18 shrink-0 overflow-hidden rounded-lg bg-cream" onClick={close}>
                    {l.image && <Image src={l.image} alt="" fill sizes="72px" className="object-cover" />}
                  </Link>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <Link href={`/products/${l.slug}`} onClick={close} className="line-clamp-2 text-[15px] leading-snug font-semibold hover:text-green">
                        {l.name}
                      </Link>
                      <button onClick={() => remove(l.variantId)} className="-mt-1 -mr-1 rounded p-1 text-muted hover:bg-red-50 hover:text-red-600" aria-label={`${l.name} সরান`}>
                        <Trash className="size-4" />
                      </button>
                    </div>
                    <p className="text-sm text-muted">{l.label}</p>
                    {l.max <= 0 ? (
                      <p className="mt-1 text-sm font-semibold text-red-600">স্টক শেষ — সরিয়ে দিন</p>
                    ) : (
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <Qty size="sm" value={l.quantity} max={Math.min(50, l.max)} onChange={(n) => setQty(l.variantId, n)} />
                        <span className="font-bold text-ink">{taka(l.price * l.quantity)}</span>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {suggestions.length > 0 && (
            <div className="px-4 py-4">
              <h3 className="mb-2 text-[15px] font-bold">আরও পছন্দ হতে পারে</h3>
              <div className="scrollbar-none -mx-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-1">
                {suggestions.map((s) => (
                  <div key={s.variant.id} className="card w-36 shrink-0 snap-start overflow-hidden">
                    <Link href={`/products/${s.slug}`} onClick={close} className="relative block aspect-square bg-cream">
                      {s.image && <Image src={s.image} alt={s.name} fill sizes="144px" className="object-cover" />}
                    </Link>
                    <div className="p-2">
                      <p className="line-clamp-1 text-[13px] font-semibold">{s.name}</p>
                      <p className="text-[13px] text-muted">
                        {s.variant.label} · <span className="font-semibold text-orange-dark">{taka(s.variant.price)}</span>
                      </p>
                      <button onClick={() => addToCart(s, 1, { open: false })} className="btn-outline mt-1.5 w-full px-2 py-1 text-[13px]">
                        যোগ করুন
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {lines.length > 0 && (
          <div className="border-t border-line bg-white px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
            <div className="mb-1 flex items-center justify-between text-[15px]">
              <span className="text-muted">সাবটোটাল</span>
              <span className="text-lg font-bold">{taka(subtotal)}</span>
            </div>
            <p className="mb-3 text-xs text-muted">ডেলিভারি চার্জ চেকআউটে এলাকা অনুযায়ী যোগ হবে</p>
            {blocked ? (
              <button disabled className="btn-orange w-full py-3 text-base">
                স্টক শেষ পণ্য সরিয়ে দিন
              </button>
            ) : (
              <Link href="/checkout" className="btn-orange w-full py-3 text-base" onClick={close}>
                অর্ডার করুন — {taka(subtotal)}
              </Link>
            )}
            <button onClick={close} className="mt-2 w-full py-1.5 text-sm text-green hover:underline">
              আরও কেনাকাটা করুন
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
