"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronRight, House, LayoutGrid, Menu, Phone, ShoppingBag, Truck, User, X } from "lucide-react";
import { cartCount, cartSubtotal, useCart, useHydrated } from "./cart-store";
import { bnDigits } from "@/lib/bn";
import { taka } from "@/lib/money";
import type { NavCategory } from "@/lib/catalog";
import { Logo } from "./logo";

export function CartButton() {
  const lines = useCart((s) => s.lines);
  const lastAdded = useCart((s) => s.lastAdded);
  const openCart = useCart((s) => s.openCart);
  const hydrated = useHydrated();
  const count = hydrated ? cartCount(lines) : 0;
  return (
    <button onClick={openCart} className="relative grid size-11 place-items-center rounded-lg text-ink hover:bg-black/5" aria-label={`কার্ট, ${bnDigits(count)}টি পণ্য`}>
      <ShoppingBag className="size-6" />
      {count > 0 && (
        <span key={lastAdded ?? 0} className="animate-pop absolute top-0.5 right-0.5 grid min-w-5 place-items-center rounded-full bg-orange px-1 text-[11px] leading-5 font-bold text-white">
          {bnDigits(count)}
        </span>
      )}
    </button>
  );
}

/** Desktop: cart pill on the right edge, like most BD shops. */
export function FloatingCart() {
  const lines = useCart((s) => s.lines);
  const openCart = useCart((s) => s.openCart);
  const hydrated = useHydrated();
  const pathname = usePathname();
  const count = cartCount(lines);
  if (!hydrated || count === 0 || pathname.startsWith("/checkout")) return null;
  return (
    <button
      onClick={openCart}
      className="fixed top-1/2 right-0 z-30 hidden -translate-y-1/2 flex-col items-center overflow-hidden rounded-l-xl bg-green text-white shadow-pop xl:flex"
      aria-label="কার্ট খুলুন"
    >
      <span className="flex flex-col items-center gap-0.5 px-3 py-2.5">
        <ShoppingBag className="size-5" aria-hidden />
        <span className="text-xs font-semibold">{bnDigits(count)}টি পণ্য</span>
      </span>
      <span className="w-full bg-orange px-2 py-1.5 text-center text-xs font-bold">{taka(cartSubtotal(lines))}</span>
    </button>
  );
}

export function MobileBottomNav() {
  const pathname = usePathname();
  const lines = useCart((s) => s.lines);
  const openCart = useCart((s) => s.openCart);
  const hydrated = useHydrated();
  const count = hydrated ? cartCount(lines) : 0;
  if (pathname.startsWith("/checkout") || pathname.startsWith("/products/")) return null;
  const item = "flex flex-1 flex-col items-center gap-0.5 py-1.5 text-[11px] font-medium";
  const on = (p: string) => (pathname === p || (p !== "/" && pathname.startsWith(p)) ? "text-green" : "text-muted");
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="মোবাইল মেনু">
      <Link href="/" className={`${item} ${on("/")}`}>
        <House className="size-5" aria-hidden />
        হোম
      </Link>
      <Link href="/collections/all" className={`${item} ${on("/collections")}`}>
        <LayoutGrid className="size-5" aria-hidden />
        সব পণ্য
      </Link>
      <button onClick={openCart} className={`${item} relative text-muted`}>
        <ShoppingBag className="size-5" aria-hidden />
        কার্ট
        {count > 0 && <span className="absolute top-0.5 left-1/2 ml-1.5 grid min-w-4.5 place-items-center rounded-full bg-orange px-1 text-[10px] leading-4.5 font-bold text-white">{bnDigits(count)}</span>}
      </button>
      <Link href="/track" className={`${item} ${on("/track")}`}>
        <Truck className="size-5" aria-hidden />
        ট্র্যাক
      </Link>
      <Link href="/account" className={`${item} ${on("/account")}`}>
        <User className="size-5" aria-hidden />
        অ্যাকাউন্ট
      </Link>
    </nav>
  );
}

export function MobileMenu({ categories, hotline }: { categories: NavCategory[]; hotline: string }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const [openPath, setOpenPath] = useState(pathname);
  if (pathname !== openPath) {
    setOpenPath(pathname);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <>
      <button onClick={() => setOpen(true)} className="grid size-11 place-items-center rounded-lg hover:bg-black/5 lg:hidden" aria-label="মেনু খুলুন">
        <Menu className="size-6" />
      </button>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="মেনু">
          <button className="animate-fade absolute inset-0 bg-ink/45" onClick={() => setOpen(false)} aria-label="মেনু বন্ধ করুন" tabIndex={-1} />
          <div className="absolute inset-y-0 left-0 flex w-[85%] max-w-sm flex-col bg-white shadow-pop" style={{ animation: "fade-in .18s ease-out" }}>
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <Logo />
              <button onClick={() => setOpen(false)} className="btn-ghost p-2" aria-label="বন্ধ করুন">
                <X className="size-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto py-2">
              <p className="px-4 pt-2 pb-1 text-xs font-semibold tracking-wide text-muted">ক্যাটাগরি</p>
              <Link href="/collections/all" className="flex items-center justify-between px-4 py-3 text-[15px] font-medium hover:bg-cream">
                সব পণ্য <ChevronRight className="size-4 text-muted" />
              </Link>
              {categories.map((c) => (
                <div key={c.id}>
                  <Link href={`/collections/${c.slug}`} className="flex items-center justify-between px-4 py-3 text-[15px] font-medium hover:bg-cream">
                    {c.name} <ChevronRight className="size-4 text-muted" />
                  </Link>
                  {c.children.map((ch) => (
                    <Link key={ch.id} href={`/collections/${ch.slug}`} className="block py-2 pr-4 pl-8 text-sm text-muted hover:bg-cream">
                      {ch.name}
                    </Link>
                  ))}
                </div>
              ))}
              <Link href="/offers" className="flex items-center justify-between px-4 py-3 text-[15px] font-semibold text-orange-dark hover:bg-cream">
                অফার <ChevronRight className="size-4" />
              </Link>
              <div className="my-2 border-t border-line" />
              <Link href="/track" className="block px-4 py-3 text-[15px] hover:bg-cream">
                অর্ডার ট্র্যাক করুন
              </Link>
              <Link href="/account" className="block px-4 py-3 text-[15px] hover:bg-cream">
                আমার অর্ডার
              </Link>
              <Link href="/pages/about" className="block px-4 py-3 text-[15px] hover:bg-cream">
                আমাদের কথা
              </Link>
            </nav>
            {hotline && (
              <a href={`tel:${hotline}`} className="m-4 btn-green">
                <Phone className="size-4" /> {bnDigits(hotline)}
              </a>
            )}
          </div>
        </div>
      )}
    </>
  );
}
