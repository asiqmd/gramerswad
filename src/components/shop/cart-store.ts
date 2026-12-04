"use client";

import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";

export type CartLine = {
  variantId: number;
  productId: number;
  slug: string;
  name: string;
  label: string;
  price: number; // paisa, last seen
  compareAtPrice: number | null;
  image: string | null;
  quantity: number;
  max: number; // last seen availability
};

type CartState = {
  lines: CartLine[];
  open: boolean;
  lastAdded: number | null;
  add: (line: Omit<CartLine, "quantity">, qty?: number) => void;
  setQty: (variantId: number, qty: number) => void;
  remove: (variantId: number) => void;
  clear: () => void;
  replace: (lines: CartLine[]) => void;
  openCart: () => void;
  closeCart: () => void;
};

export const MAX_PER_LINE = 50;

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      open: false,
      lastAdded: null,
      add: (line, qty = 1) =>
        set((s) => {
          const existing = s.lines.find((l) => l.variantId === line.variantId);
          const cap = Math.max(1, Math.min(MAX_PER_LINE, line.max));
          const lines = existing
            ? s.lines.map((l) => (l.variantId === line.variantId ? { ...l, ...line, quantity: Math.min(cap, l.quantity + qty) } : l))
            : [...s.lines, { ...line, quantity: Math.min(cap, qty) }];
          return { lines, lastAdded: Date.now() };
        }),
      setQty: (variantId, qty) =>
        set((s) => ({
          lines: s.lines
            .map((l) => (l.variantId === variantId ? { ...l, quantity: Math.max(0, Math.min(qty, MAX_PER_LINE, Math.max(l.max, 1))) } : l))
            .filter((l) => l.quantity > 0),
        })),
      remove: (variantId) => set((s) => ({ lines: s.lines.filter((l) => l.variantId !== variantId) })),
      clear: () => set({ lines: [] }),
      replace: (lines) => set({ lines }),
      openCart: () => set({ open: true }),
      closeCart: () => set({ open: false }),
    }),
    { name: "gs-cart", version: 1, partialize: (s) => ({ lines: s.lines }) },
  ),
);

export const cartCount = (lines: CartLine[]) => lines.reduce((n, l) => n + l.quantity, 0);
export const cartSubtotal = (lines: CartLine[]) => lines.reduce((n, l) => n + l.price * l.quantity, 0);

/** true after the persisted cart has loaded in the browser (avoids SSR mismatches). */
export function useHydrated() {
  return useSyncExternalStore(
    (cb) => useCart.persist.onFinishHydration(cb),
    () => useCart.persist.hasHydrated(),
    () => false,
  );
}
