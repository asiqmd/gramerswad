"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { refreshCart, type Suggestion } from "@/app/(shop)/cart-actions";
import { useCart, useHydrated, type CartLine } from "./cart-store";
import { taka } from "@/lib/money";

/**
 * Brings the browser cart in line with the server: current prices, names and stock.
 * Returns human-readable notices for anything that changed.
 */
export function useCartSync(active: boolean) {
  const hydrated = useHydrated();
  const lines = useCart((s) => s.lines);
  const replace = useCart((s) => s.replace);
  const [notices, setNotices] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [synced, setSynced] = useState(false);
  const key = lines.map((l) => l.variantId).sort().join(",");
  const busy = useRef(false);

  const sync = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setSyncing(true);
    try {
      const current = useCart.getState().lines;
      const res = await refreshCart(current.map((l) => l.variantId));
      const live = new Map(res.lines.map((l) => [l.variantId, l]));
      const msgs: string[] = [];
      const next: CartLine[] = [];
      for (const l of current) {
        const v = live.get(l.variantId);
        if (!v) {
          msgs.push(`${l.name} (${l.label}) এখন আর পাওয়া যাচ্ছে না, কার্ট থেকে সরানো হয়েছে।`);
          continue;
        }
        if (v.price !== l.price) msgs.push(`${v.name} (${v.label}) এর দাম এখন ${taka(v.price)}।`);
        let quantity = l.quantity;
        if (v.available > 0 && quantity > v.available) {
          quantity = v.available;
          msgs.push(`${v.name} (${v.label}) মাত্র ${quantity}টি আছে, পরিমাণ কমানো হয়েছে।`);
        }
        next.push({ ...l, ...v, max: v.available, quantity });
      }
      const changed = JSON.stringify(next) !== JSON.stringify(current);
      if (changed) replace(next);
      setNotices(msgs);
      setSuggestions(res.suggestions);
      setSynced(true);
    } catch {
      // offline or server hiccup: keep the local cart as it is
    } finally {
      busy.current = false;
      setSyncing(false);
    }
  }, [replace]);

  useEffect(() => {
    if (!active || !hydrated) return;
    // re-sync when the set of products changes while open (next tick, so quick changes collapse into one call)
    const t = setTimeout(() => void sync(), 0);
    return () => clearTimeout(t);
  }, [active, hydrated, key, sync]);

  return { notices, suggestions, syncing, synced, sync };
}
