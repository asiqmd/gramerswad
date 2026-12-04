"use client";

/** Browser-side Meta Pixel + GA4 events. Safe to call when neither is configured. */
type Item = { id: number | string; name: string; price: number; quantity: number; variant?: string };

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    gtag?: (...args: unknown[]) => void;
  }
}

const taka = (paisa: number) => Math.round(paisa) / 100;

export function trackEvent(
  name: "ViewContent" | "AddToCart" | "InitiateCheckout" | "Purchase" | "Search",
  data: { items?: Item[]; value?: number; search?: string; orderNumber?: string },
  eventId?: string,
  attempt = 0,
) {
  if (typeof window === "undefined") return;
  // On a first page load this can run before the Pixel / GA scripts have defined fbq / gtag
  // (they load afterInteractive). Wait for them for up to ~3 s instead of dropping the event.
  if (!window.fbq && !window.gtag) {
    if (attempt < 20) setTimeout(() => trackEvent(name, data, eventId, attempt + 1), 150);
    return;
  }
  const value = data.value != null ? taka(data.value) : undefined;
  try {
    if (window.fbq) {
      const params: Record<string, unknown> = { currency: "BDT" };
      if (value != null) params.value = value;
      if (data.items) {
        params.content_ids = data.items.map((i) => String(i.id));
        params.content_type = "product";
        params.contents = data.items.map((i) => ({ id: String(i.id), quantity: i.quantity, item_price: taka(i.price) }));
        params.num_items = data.items.reduce((n, i) => n + i.quantity, 0);
      }
      if (data.search) params.search_string = data.search;
      window.fbq("track", name, params, eventId ? { eventID: eventId } : undefined);
    }
    if (window.gtag) {
      const ga: Record<string, string> = {
        ViewContent: "view_item",
        AddToCart: "add_to_cart",
        InitiateCheckout: "begin_checkout",
        Purchase: "purchase",
        Search: "search",
      };
      window.gtag("event", ga[name], {
        currency: "BDT",
        value,
        transaction_id: data.orderNumber,
        search_term: data.search,
        items: data.items?.map((i) => ({ item_id: String(i.id), item_name: i.name, item_variant: i.variant, price: taka(i.price), quantity: i.quantity })),
      });
    }
  } catch {
    // analytics must never break the shop
  }
}
