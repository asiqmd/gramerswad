"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, HandCoins, MessageCircle, Phone, ShoppingBag } from "lucide-react";
import { useCart, useHydrated } from "./cart-store";
import { useAddToCart } from "./add-to-cart";
import { Qty } from "./qty";
import { Price } from "./price";
import { bnDigits } from "@/lib/bn";
import { taka } from "@/lib/money";

type Variant = { id: number; label: string; price: number; compareAtPrice: number | null };

export function BuyBox({
  product,
  variants,
  stock,
  hotline,
  whatsapp,
}: {
  product: { id: number; slug: string; name: string; image: string | null };
  variants: Variant[];
  stock: Record<number, number>;
  hotline: string;
  whatsapp: string;
}) {
  const firstAvailable = variants.find((v) => (stock[v.id] ?? 0) > 0) ?? variants[0];
  const [vid, setVid] = useState(firstAvailable.id);
  const [qty, setQty] = useState(1);
  const v = variants.find((x) => x.id === vid) ?? variants[0];
  const available = stock[v.id] ?? 0;
  const hydrated = useHydrated();
  const line = useCart((s) => s.lines.find((l) => l.variantId === v.id));
  const openCart = useCart((s) => s.openCart);
  const addToCart = useAddToCart();
  const router = useRouter();
  const payload = { productId: product.id, slug: product.slug, name: product.name, image: product.image, variant: { ...v, available } };
  const maxQty = Math.max(1, Math.min(50, available - (line?.quantity ?? 0)));
  const waText = encodeURIComponent(`আমি অর্ডার করতে চাই: ${product.name} (${v.label}) × ${qty}`);

  const actions = (
    <div className="grid grid-cols-2 gap-2">
      {hydrated && line ? (
        <button onClick={openCart} className="btn-outline py-3 text-base">
          <Check className="size-5" /> কার্টে আছে ({bnDigits(line.quantity)})
        </button>
      ) : (
        <button onClick={() => addToCart(payload, qty)} disabled={available <= 0} className="btn-outline py-3 text-base">
          <ShoppingBag className="size-5" /> কার্টে নিন
        </button>
      )}
      <button
        onClick={() => {
          if (!line) addToCart(payload, qty, { open: false });
          router.push("/checkout");
        }}
        disabled={available <= 0}
        className="btn-orange py-3 text-base"
      >
        এখনই কিনুন
      </button>
    </div>
  );

  return (
    <div className="space-y-4">
      <div>
        <Price price={v.price} compareAt={v.compareAtPrice} size="lg" />
        <p className="mt-1.5 flex items-center gap-1.5 text-sm text-green">
          <HandCoins className="size-4 shrink-0" aria-hidden />
          <span>
            <b>গ্রামের দামে</b> — দালাল ছাড়া, সরাসরি গ্রাম থেকে
          </span>
        </p>
      </div>

      {variants.length > 1 && (
        <fieldset>
          <legend className="mb-2 text-[15px] font-semibold">সাইজ: {v.label}</legend>
          <div className="flex flex-wrap gap-2">
            {variants.map((x) => {
              const out = (stock[x.id] ?? 0) <= 0;
              return (
                <button
                  key={x.id}
                  type="button"
                  onClick={() => {
                    setVid(x.id);
                    setQty(1);
                  }}
                  aria-pressed={x.id === vid}
                  className={`min-w-20 rounded-lg border-2 px-3 py-2 text-left text-sm transition ${
                    x.id === vid ? "border-green bg-green-50" : "border-line bg-white hover:border-green/50"
                  } ${out ? "opacity-55" : ""}`}
                >
                  <span className="block font-semibold">{x.label}</span>
                  <span className="block text-[13px] text-muted">{out ? "স্টক শেষ" : taka(x.price)}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {available > 0 && <Qty value={Math.min(qty, maxQty)} max={maxQty} onChange={setQty} />}
        <span className={`text-sm font-medium ${available <= 0 ? "text-red-600" : available <= 5 ? "text-orange-dark" : "text-green"}`}>
          {available <= 0 ? "এই সাইজ এখন স্টকে নেই" : available <= 5 ? `মাত্র ${bnDigits(available)}টি বাকি` : "স্টকে আছে"}
        </span>
      </div>

      {actions}

      {(hotline || whatsapp) && (
        <div className="grid grid-cols-2 gap-2">
          {hotline && (
            <a href={`tel:${hotline}`} className="btn border border-line bg-white py-2.5 text-sm text-ink hover:border-green">
              <Phone className="size-4 text-green" /> কল করে অর্ডার
            </a>
          )}
          {whatsapp && (
            <a href={`https://wa.me/${whatsapp}?text=${waText}`} target="_blank" rel="noopener noreferrer" className="btn border border-line bg-white py-2.5 text-sm text-ink hover:border-green">
              <MessageCircle className="size-4 text-[#25D366]" /> হোয়াটসঅ্যাপে অর্ডার
            </a>
          )}
        </div>
      )}

      {/* sticky bar on phones */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white px-3 pt-2 pb-[max(8px,env(safe-area-inset-bottom))] shadow-pop md:hidden">
        <div className="mb-1.5 flex items-center justify-between text-sm">
          <span className="truncate font-semibold">
            {product.name} · {v.label}
          </span>
          <span className="font-bold text-orange-dark">{taka(v.price * qty)}</span>
        </div>
        {available > 0 ? (
          actions
        ) : (
          <Link href="/collections/all" className="btn-green w-full">
            অন্য পণ্য দেখুন
          </Link>
        )}
      </div>
    </div>
  );
}
