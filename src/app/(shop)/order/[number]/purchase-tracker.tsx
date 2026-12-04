"use client";

import { useEffect } from "react";
import { trackEvent } from "@/lib/analytics-client";

/** Fires Purchase once per order in this browser (event_id = order number, shared with CAPI). */
export function PurchaseTracker({ number, total, items }: { number: string; total: number; items: { id: number; name: string; price: number; quantity: number; variant: string }[] }) {
  useEffect(() => {
    const key = `gs-purchase-${number}`;
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, "1");
    trackEvent("Purchase", { value: total, items, orderNumber: number }, number);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [number]);
  return null;
}
