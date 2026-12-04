"use client";

import { useEffect } from "react";
import { trackEvent } from "@/lib/analytics-client";

export function SearchTracker({ q }: { q: string }) {
  useEffect(() => trackEvent("Search", { search: q }), [q]);
  return null;
}

export function ViewContentTracker({ id, name, price, label }: { id: number; name: string; price: number; label: string }) {
  useEffect(() => trackEvent("ViewContent", { value: price, items: [{ id, name, price, quantity: 1, variant: label }] }), [id, name, price, label]);
  return null;
}
