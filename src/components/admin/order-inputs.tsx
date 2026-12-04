"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Minus, Plus, Search, Trash, LoaderCircle } from "lucide-react";
import { takaEn } from "@/lib/money";
import type { PickVariant } from "@/app/admin/(panel)/orders/actions";
import { searchVariantsAction } from "@/app/admin/(panel)/orders/actions";

export type LineItem = { variantId: number; productName: string; label: string; sku: string; price: number; quantity: number; image: string | null; available?: number };
export type PlaceOpt = { id: number; name: string; bnName: string; thanas: { id: number; name: string; bnName: string }[] };

/** Search box that finds active variants by name or SKU and adds them to the list. */
export function VariantPicker({ onPick, exclude = [] }: { onPick: (v: PickVariant) => void; exclude?: number[] }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<PickVariant[]>([]);
  const [resultFor, setResultFor] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const loading = open && resultFor !== q;
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);
  const seq = useRef(0);

  useEffect(() => {
    if (!open) return;
    const mine = ++seq.current;
    const h = setTimeout(async () => {
      const r = await searchVariantsAction(q);
      if (mine === seq.current) {
        setResults(r);
        setActive(0);
        setResultFor(q);
      }
    }, 180);
    return () => clearTimeout(h);
  }, [q, open]);

  useEffect(() => {
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const pick = (v: PickVariant) => {
    onPick(v);
    setQ("");
    setOpen(false);
  };

  return (
    <div ref={box} className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
      <input
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, results.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (results[active]) pick(results[active]);
          } else if (e.key === "Escape") setOpen(false);
        }}
        placeholder="Add product: type a name or SKU"
        className="field py-2 pl-9 text-sm"
      />
      {open && (
        <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-30 mt-1 max-h-80 overflow-y-auto rounded-lg border border-line bg-white py-1 shadow-pop">
          {loading && !results.length && (
            <li className="flex items-center gap-2 px-3 py-2 text-sm text-muted">
              <LoaderCircle className="size-4 animate-spin" /> Searching…
            </li>
          )}
          {!loading && !results.length && <li className="px-3 py-2 text-sm text-muted">No products found.</li>}
          {results.map((v, i) => {
            const added = exclude.includes(v.variantId);
            return (
              <li
                key={v.variantId}
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(v);
                }}
                className={`flex cursor-pointer items-center gap-3 px-3 py-2 text-sm ${i === active ? "bg-green-50" : ""}`}
              >
                <div className="size-9 shrink-0 overflow-hidden rounded bg-cream">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {v.image && <img src={v.image} alt="" className="size-full object-cover" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{v.productName}</p>
                  <p className="text-xs text-muted">
                    {v.label} · <span className="font-mono">{v.sku}</span>
                    {added && " · in order"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="tabular-nums">{takaEn(v.price)}</p>
                  <p className={`text-xs ${v.available > 0 ? "text-muted" : "font-medium text-red-700"}`}>{v.available > 0 ? `${v.available} in stock` : "Out of stock"}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function LineEditor({ items, onChange, availability }: { items: LineItem[]; onChange: (items: LineItem[]) => void; availability?: Map<number, number> }) {
  const set = (id: number, q: number) => onChange(items.map((i) => (i.variantId === id ? { ...i, quantity: Math.max(1, Math.min(50, q)) } : i)));
  const remove = (id: number) => onChange(items.filter((i) => i.variantId !== id));
  if (!items.length) return <p className="px-4 py-6 text-center text-sm text-muted">No items yet. Search above to add products.</p>;
  return (
    <ul className="@container divide-y divide-line">
      {items.map((i) => {
        const avail = availability?.get(i.variantId);
        return (
          <li key={i.variantId} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 text-sm @lg:flex-nowrap">
            <div className="size-11 shrink-0 overflow-hidden rounded-md bg-cream">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {i.image && <img src={i.image} alt="" className="size-full object-cover" />}
            </div>
            <div className="min-w-0 flex-1 basis-[calc(100%-3.5rem)] @lg:basis-auto">
              <p className="truncate font-medium">{i.productName}</p>
              <p className="text-xs text-muted">
                {i.label} · <span className="font-mono">{i.sku}</span> · {takaEn(i.price)}
                {avail != null && avail < i.quantity && <span className="font-medium text-red-700"> · only {avail} free in stock</span>}
              </p>
            </div>
            <div className="ml-14 flex items-center rounded-lg border border-line @lg:ml-0">
              <button type="button" onClick={() => set(i.variantId, i.quantity - 1)} disabled={i.quantity <= 1} className="p-1.5 hover:bg-black/5 disabled:opacity-40" aria-label={`Fewer ${i.productName}`}>
                <Minus className="size-3.5" />
              </button>
              <input
                value={i.quantity}
                onChange={(e) => set(i.variantId, Number(e.target.value.replace(/\D/g, "")) || 1)}
                inputMode="numeric"
                className="w-9 bg-transparent text-center tabular-nums outline-none"
                aria-label={`Quantity of ${i.productName}`}
              />
              <button type="button" onClick={() => set(i.variantId, i.quantity + 1)} disabled={i.quantity >= 50} className="p-1.5 hover:bg-black/5 disabled:opacity-40" aria-label={`More ${i.productName}`}>
                <Plus className="size-3.5" />
              </button>
            </div>
            <span className="ml-auto w-20 text-right font-medium tabular-nums @lg:ml-0">{takaEn(i.price * i.quantity)}</span>
            <button type="button" onClick={() => remove(i.variantId)} className="rounded p-1.5 text-muted hover:bg-red-50 hover:text-red-700" aria-label={`Remove ${i.productName}`}>
              <Trash className="size-4" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function PlaceFields({
  places,
  districtId,
  thanaId,
  onChange,
  errors = {},
}: {
  places: PlaceOpt[];
  districtId: number | null;
  thanaId: number | null;
  onChange: (d: number | null, t: number | null) => void;
  errors?: Record<string, string>;
}) {
  const district = places.find((p) => p.id === districtId);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block">
        <span className="label">District</span>
        <select value={districtId ?? ""} onChange={(e) => onChange(Number(e.target.value) || null, null)} className={`field text-sm ${errors.districtId ? "field-error" : ""}`}>
          <option value="">Choose district</option>
          {places.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.bnName}
            </option>
          ))}
        </select>
        {errors.districtId && <span className="mt-1 block text-xs text-red-600">{errors.districtId}</span>}
      </label>
      <label className="block">
        <span className="label">Thana / area {district?.thanas.length ? "" : <span className="font-normal text-muted">(optional)</span>}</span>
        <select value={thanaId ?? ""} onChange={(e) => onChange(districtId, Number(e.target.value) || null)} disabled={!district?.thanas.length} className="field text-sm disabled:bg-stone-50">
          <option value="">{district?.thanas.length ? "Choose area" : "—"}</option>
          {district?.thanas.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} · {t.bnName}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function newKey() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
