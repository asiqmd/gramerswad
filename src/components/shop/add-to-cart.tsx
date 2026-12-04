"use client";

import { useRouter } from "next/navigation";
import { Check, ShoppingBag } from "lucide-react";
import { useCart, useHydrated } from "./cart-store";
import { trackEvent } from "@/lib/analytics-client";

export type AddPayload = {
  productId: number;
  slug: string;
  name: string;
  image: string | null;
  variant: { id: number; label: string; price: number; compareAtPrice: number | null; available: number };
};

export function useAddToCart() {
  const add = useCart((s) => s.add);
  const openCart = useCart((s) => s.openCart);
  return (p: AddPayload, qty = 1, opts: { open?: boolean } = {}) => {
    add(
      {
        variantId: p.variant.id,
        productId: p.productId,
        slug: p.slug,
        name: p.name,
        label: p.variant.label,
        price: p.variant.price,
        compareAtPrice: p.variant.compareAtPrice,
        image: p.image,
        max: p.variant.available,
      },
      qty,
    );
    trackEvent("AddToCart", {
      value: p.variant.price * qty,
      items: [{ id: p.variant.id, name: p.name, price: p.variant.price, quantity: qty, variant: p.variant.label }],
    });
    if (opts.open !== false) openCart();
  };
}

/** Compact buttons used on product cards. */
export function CardButtons({ payload }: { payload: AddPayload }) {
  const addToCart = useAddToCart();
  const router = useRouter();
  const hydrated = useHydrated();
  const inCart = useCart((s) => s.lines.some((l) => l.variantId === payload.variant.id));
  const soldOut = payload.variant.available <= 0;

  if (soldOut) {
    return (
      <button disabled className="btn w-full cursor-not-allowed bg-stone-100 py-2 text-sm text-muted">
        স্টক শেষ
      </button>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-1.5">
      <button
        type="button"
        onClick={() => addToCart(payload)}
        className="btn-outline px-2 py-2 text-[13px] sm:text-sm"
        aria-label={`${payload.name} কার্টে যোগ করুন`}
      >
        {hydrated && inCart ? <Check className="size-4" aria-hidden /> : <ShoppingBag className="size-4" aria-hidden />}
        <span>{hydrated && inCart ? "কার্টে আছে" : "কার্টে নিন"}</span>
      </button>
      <button
        type="button"
        onClick={() => {
          if (!inCart) addToCart(payload, 1, { open: false });
          router.push("/checkout");
        }}
        className="btn-orange px-2 py-2 text-[13px] sm:text-sm"
      >
        এখনই কিনুন
      </button>
    </div>
  );
}
