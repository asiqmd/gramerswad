"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ImagePlus, LoaderCircle, Plus, Star, Trash, TriangleAlert, X } from "lucide-react";
import { takaEn } from "@/lib/money";
import { toast } from "@/components/admin/toast";
import { ActionButton } from "@/components/admin/forms";
import { uploadImage } from "@/components/admin/upload";
import { LineEditor, VariantPicker, type LineItem } from "@/components/admin/order-inputs";
import { deleteProductAction, saveProductAction } from "../actions";

type VariantRow = {
  key: string;
  id: number | null;
  label: string;
  sku: string;
  price: string;
  compareAtPrice: string;
  weightGrams: string;
  lowStockThreshold: string;
  isActive: boolean;
  openingStock: string;
  stock: number;
  onHand: number;
  hasOrders: boolean;
};

export type ProductFormData = {
  id: number | null;
  name: string;
  nameEn: string;
  slug: string;
  categoryId: number;
  brandId: number | null;
  shortDescription: string;
  description: string;
  isActive: boolean;
  isFeatured: boolean;
  isBestSeller: boolean;
  isNew: boolean;
  freeDelivery: boolean;
  isCombo: boolean;
  origin: string;
  ingredients: string;
  shelfLife: string;
  storage: string;
  bstiNumber: string;
  seoTitle: string;
  seoDescription: string;
  sortOrder: number;
  images: { url: string; alt: string }[];
  variants: VariantRow[];
  combo: (LineItem & { quantity: number })[];
};

const money = (s: string): number | null => {
  const t = s.replace(/,/g, "").trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
};
const int = (s: string, d = 0) => {
  const n = Number.parseInt(s, 10);
  return Number.isFinite(n) ? n : d;
};
let seq = 0;

export function ProductForm({ data, categories, brands }: { data: ProductFormData; categories: { id: number; name: string; nameEn: string | null; parentId: number | null }[]; brands: { id: number; name: string }[] }) {
  const router = useRouter();
  const [f, setF] = useState(data);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const [uploading, setUploading] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const [savedJson, setSavedJson] = useState(() => JSON.stringify(data));
  const [shownData, setShownData] = useState(data);
  if (data !== shownData) {
    // fresh data from the server after a save
    setShownData(data);
    setSavedJson(JSON.stringify(data));
    setF(data);
  }
  const dirty = JSON.stringify(f) !== savedJson;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = <K extends keyof ProductFormData>(k: K, v: ProductFormData[K]) => setF((s) => ({ ...s, [k]: v }));
  const setVariant = (key: string, patch: Partial<VariantRow>) => setF((s) => ({ ...s, variants: s.variants.map((v) => (v.key === key ? { ...v, ...patch } : v)) }));
  const err = (k: string) => (errors[k] ? <span className="mt-1 block text-xs text-red-600">{errors[k]}</span> : null);

  const comboValue = useMemo(() => f.combo.reduce((s, c) => s + c.price * c.quantity, 0), [f.combo]);

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const list = Array.from(files).slice(0, 12 - f.images.length);
    setUploading((n) => n + list.length);
    for (const file of list) {
      try {
        const url = await uploadImage(file, "products", f.nameEn || f.slug || undefined);
        setF((s) => ({ ...s, images: [...s.images, { url, alt: "" }] }));
      } catch (e) {
        toast(false, `${file.name}: ${(e as Error).message}`);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  const moveImage = (i: number, d: -1 | 1) =>
    setF((s) => {
      const imgs = [...s.images];
      const j = i + d;
      if (j < 0 || j >= imgs.length) return s;
      [imgs[i], imgs[j]] = [imgs[j], imgs[i]];
      return { ...s, images: imgs };
    });

  const save = () => {
    const fe: Record<string, string> = {};
    const variants = f.variants.map((v, i) => {
      const price = money(v.price);
      const cmp = money(v.compareAtPrice);
      if (price == null || Number.isNaN(price)) fe[`variants.${i}.price`] = "Enter a price";
      if (Number.isNaN(cmp)) fe[`variants.${i}.compareAtPrice`] = "Enter a number";
      return {
        id: v.id,
        label: v.label,
        sku: v.sku,
        price: price ?? 0,
        compareAtPrice: cmp && !Number.isNaN(cmp) ? cmp : null,
        weightGrams: int(v.weightGrams, 500),
        lowStockThreshold: int(v.lowStockThreshold, 5),
        isActive: v.isActive,
        openingStock: v.id ? null : int(v.openingStock, 0) || null,
      };
    });
    if (Object.keys(fe).length) {
      setErrors(fe);
      return toast(false, "Check the highlighted fields.");
    }
    start(async () => {
      const r = await saveProductAction(f.id, {
        name: f.name,
        nameEn: f.nameEn || null,
        slug: f.slug,
        categoryId: f.categoryId,
        brandId: f.brandId,
        shortDescription: f.shortDescription || null,
        description: f.description,
        isActive: f.isActive,
        isFeatured: f.isFeatured,
        isBestSeller: f.isBestSeller,
        isNew: f.isNew,
        freeDelivery: f.freeDelivery,
        isCombo: f.isCombo,
        origin: f.origin || null,
        ingredients: f.ingredients || null,
        shelfLife: f.shelfLife || null,
        storage: f.storage || null,
        bstiNumber: f.bstiNumber || null,
        seoTitle: f.seoTitle || null,
        seoDescription: f.seoDescription || null,
        sortOrder: f.sortOrder,
        images: f.images.map((i) => ({ url: i.url, alt: i.alt || null })),
        variants,
        combo: f.combo.map((c) => ({ variantId: c.variantId, quantity: c.quantity })),
      });
      setErrors(r.ok ? {} : ((r as { fieldErrors?: Record<string, string> }).fieldErrors ?? {}));
      toast(r.ok, r.message);
      if (r.ok && !f.id && r.data) {
        setSavedJson(JSON.stringify(f));
        router.replace(`/admin/products/${r.data.id}`);
      }
    });
  };

  const box = "rounded-xl border border-line bg-white p-4";
  const h2 = "mb-3 text-sm font-semibold";

  return (
    <div className="pb-24">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <section className={box}>
            <h2 className={h2}>Basics</h2>
            <div className="space-y-3">
              <label className="block">
                <span className="label">Name in Bangla (shown in the shop)</span>
                <input value={f.name} onChange={(e) => set("name", e.target.value)} lang="bn" placeholder="যেমন: খাঁটি সরিষার তেল" className={`field ${errors.name ? "field-error" : ""}`} />
                {err("name")}
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="label">English name (admin, search, SEO)</span>
                  <input value={f.nameEn} onChange={(e) => set("nameEn", e.target.value)} placeholder="Mustard oil, cold-pressed" className="field text-sm" />
                </label>
                <label className="block">
                  <span className="label">URL slug</span>
                  <input value={f.slug} onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} placeholder="made from the English name" className={`field font-mono text-sm ${errors.slug ? "field-error" : ""}`} />
                  {err("slug")}
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="label">Category</span>
                  <select value={f.categoryId} onChange={(e) => set("categoryId", Number(e.target.value))} className={`field text-sm ${errors.categoryId ? "field-error" : ""}`}>
                    {!categories.length && <option value={0}>Create a category first</option>}
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.parentId ? "— " : ""}
                        {c.nameEn ? `${c.nameEn} · ${c.name}` : c.name}
                      </option>
                    ))}
                  </select>
                  {err("categoryId")}
                </label>
                <label className="block">
                  <span className="label">Brand / source</span>
                  <select value={f.brandId ?? ""} onChange={(e) => set("brandId", Number(e.target.value) || null)} className="field text-sm">
                    <option value="">None</option>
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block">
                <span className="label">Short description</span>
                <input value={f.shortDescription} onChange={(e) => set("shortDescription", e.target.value)} lang="bn" maxLength={300} placeholder="One line under the price" className="field text-sm" />
              </label>
              <label className="block">
                <span className="label">Full description</span>
                <textarea value={f.description} onChange={(e) => set("description", e.target.value)} lang="bn" rows={9} className="field font-mono text-sm leading-6" />
                <span className="mt-1 block text-xs text-muted">Markdown: ## heading, **bold**, - list item, blank line between paragraphs.</span>
              </label>
            </div>
          </section>

          <section className={box}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Photos</h2>
              <span className="text-xs text-muted">First photo is the main one · square photos look best</span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {f.images.map((im, i) => (
                <figure key={im.url} className="group relative overflow-hidden rounded-lg border border-line">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={im.url} alt={im.alt} className="aspect-square w-full bg-cream object-cover" />
                  {i === 0 && (
                    <span className="absolute top-1.5 left-1.5 flex items-center gap-1 rounded bg-green px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      <Star className="size-3" /> Main
                    </span>
                  )}
                  <div className="absolute top-1.5 right-1.5 flex gap-1">
                    <button type="button" onClick={() => moveImage(i, -1)} disabled={i === 0} className="rounded bg-white/90 p-1 shadow disabled:hidden" aria-label="Move earlier">
                      <ArrowUp className="size-3.5 -rotate-90" />
                    </button>
                    <button type="button" onClick={() => moveImage(i, 1)} disabled={i === f.images.length - 1} className="rounded bg-white/90 p-1 shadow disabled:hidden" aria-label="Move later">
                      <ArrowDown className="size-3.5 -rotate-90" />
                    </button>
                    <button type="button" onClick={() => set("images", f.images.filter((_, j) => j !== i))} className="rounded bg-white/90 p-1 text-red-700 shadow" aria-label="Remove photo">
                      <X className="size-3.5" />
                    </button>
                  </div>
                  <input
                    value={im.alt}
                    onChange={(e) => set("images", f.images.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)))}
                    placeholder="Describe the photo"
                    aria-label="Photo description"
                    className="w-full border-t border-line px-2 py-1.5 text-xs outline-none focus:bg-green-50"
                  />
                </figure>
              ))}
              {f.images.length < 12 && (
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    void onFiles(e.dataTransfer.files);
                  }}
                  className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-line text-sm text-muted hover:border-green hover:text-green"
                >
                  {uploading ? <LoaderCircle className="size-6 animate-spin" /> : <ImagePlus className="size-6" />}
                  {uploading ? `Uploading ${uploading}…` : "Add photos"}
                  <span className="text-[11px]">or drop them here</span>
                </button>
              )}
            </div>
            <input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={(e) => (void onFiles(e.target.files), (e.target.value = ""))} />
          </section>

          {f.isCombo ? (
            <section className="rounded-xl border border-line bg-white">
              <header className="flex items-center justify-between border-b border-line px-4 py-2.5">
                <h2 className="text-sm font-semibold">What&apos;s in the combo</h2>
                <span className="text-xs text-muted">Stock comes from these products</span>
              </header>
              <div className="border-b border-line p-3">
                <VariantPicker
                  exclude={f.combo.map((c) => c.variantId)}
                  onPick={(v) =>
                    set(
                      "combo",
                      f.combo.some((c) => c.variantId === v.variantId)
                        ? f.combo.map((c) => (c.variantId === v.variantId ? { ...c, quantity: c.quantity + 1 } : c))
                        : [...f.combo, { variantId: v.variantId, productName: v.productName, label: v.label, sku: v.sku, price: v.price, quantity: 1, image: v.image }],
                    )
                  }
                />
                {err("combo")}
              </div>
              <LineEditor items={f.combo} onChange={(items) => set("combo", items)} />
              {f.combo.length > 0 && (
                <p className="border-t border-line px-4 py-2.5 text-right text-sm text-muted">
                  Separately: <span className="font-medium text-ink tabular-nums">{takaEn(comboValue)}</span>
                  {money(f.variants[0]?.price ?? "") ? <> · combo saves the customer {takaEn(Math.max(0, comboValue - (money(f.variants[0].price) ?? 0)))}</> : null}
                </p>
              )}
            </section>
          ) : null}

          <section className="rounded-xl border border-line bg-white">
            <header className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <h2 className="text-sm font-semibold">{f.isCombo ? "Combo price" : "Sizes & prices"}</h2>
              {!f.isCombo && (
                <button
                  type="button"
                  onClick={() =>
                    set("variants", [
                      ...f.variants,
                      { key: `n${++seq}-${Date.now()}`, id: null, label: "", sku: f.variants[0]?.sku ? f.variants[0].sku.replace(/-[^-]*$/, "-") : "", price: "", compareAtPrice: "", weightGrams: "1000", lowStockThreshold: "5", isActive: true, openingStock: "", stock: 0, onHand: 0, hasOrders: false },
                    ])
                  }
                  className="btn-ghost px-2 py-1 text-xs"
                >
                  <Plus className="size-3.5" /> Add size
                </button>
              )}
            </header>
            {errors.variants && <p className="px-4 pt-2 text-xs text-red-600">{errors.variants}</p>}
            <div className="divide-y divide-line">
              {f.variants.map((v, i) => (
                <div key={v.key} className={`grid grid-cols-2 gap-2.5 p-4 sm:grid-cols-6 ${v.isActive ? "" : "bg-stone-50"}`}>
                  <label className="col-span-1 block sm:col-span-1">
                    <span className="label text-xs">Size label</span>
                    <input value={v.label} onChange={(e) => setVariant(v.key, { label: e.target.value })} lang="bn" placeholder="১ কেজি" className={`field py-2 text-sm ${errors[`variants.${i}.label`] ? "field-error" : ""}`} />
                    {err(`variants.${i}.label`)}
                  </label>
                  <label className="col-span-1 block sm:col-span-1">
                    <span className="label text-xs">SKU</span>
                    <input value={v.sku} onChange={(e) => setVariant(v.key, { sku: e.target.value.toUpperCase() })} placeholder="OIL-MST-1" className={`field py-2 font-mono text-sm ${errors[`variants.${i}.sku`] ? "field-error" : ""}`} />
                    {err(`variants.${i}.sku`)}
                  </label>
                  <label className="block">
                    <span className="label text-xs">Price ৳</span>
                    <input value={v.price} onChange={(e) => setVariant(v.key, { price: e.target.value })} inputMode="decimal" className={`field py-2 text-sm ${errors[`variants.${i}.price`] ? "field-error" : ""}`} />
                    {err(`variants.${i}.price`)}
                  </label>
                  <label className="block">
                    <span className="label text-xs">Was ৳ <span className="font-normal text-muted">(opt.)</span></span>
                    <input value={v.compareAtPrice} onChange={(e) => setVariant(v.key, { compareAtPrice: e.target.value })} inputMode="decimal" className={`field py-2 text-sm ${errors[`variants.${i}.compareAtPrice`] ? "field-error" : ""}`} />
                    {err(`variants.${i}.compareAtPrice`)}
                  </label>
                  <label className="block">
                    <span className="label text-xs">Weight (g)</span>
                    <input value={v.weightGrams} onChange={(e) => setVariant(v.key, { weightGrams: e.target.value.replace(/\D/g, "") })} inputMode="numeric" className="field py-2 text-sm" />
                  </label>
                  {v.id || f.isCombo ? (
                    <div className="block">
                      <span className="label text-xs">Available</span>
                      <p className={`py-2 text-sm font-medium tabular-nums ${v.stock <= 0 ? "text-red-700" : ""}`}>{v.stock}</p>
                    </div>
                  ) : (
                    <label className="block">
                      <span className="label text-xs">Opening stock</span>
                      <input value={v.openingStock} onChange={(e) => setVariant(v.key, { openingStock: e.target.value.replace(/\D/g, "") })} inputMode="numeric" placeholder="0" className="field py-2 text-sm" />
                    </label>
                  )}
                  <div className="col-span-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:col-span-6">
                    <label className="flex items-center gap-1.5">
                      Low-stock alert at
                      <input value={v.lowStockThreshold} onChange={(e) => setVariant(v.key, { lowStockThreshold: e.target.value.replace(/\D/g, "") })} inputMode="numeric" className="field w-16 px-2 py-1 text-xs" />
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input type="checkbox" checked={v.isActive} onChange={(e) => setVariant(v.key, { isActive: e.target.checked })} className="size-4 accent-green" /> On sale
                    </label>
                    {!f.isCombo && f.variants.length > 1 && (
                      <button
                        type="button"
                        onClick={() => set("variants", f.variants.filter((x) => x.key !== v.key))}
                        className="ml-auto inline-flex items-center gap-1 text-red-700 hover:underline"
                        title={v.hasOrders ? "Has orders: it will be hidden, not deleted" : "Remove this size"}
                      >
                        <Trash className="size-3.5" /> {v.hasOrders ? "Retire" : "Remove"}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <p className="border-t border-line px-4 py-2.5 text-xs text-muted">Weight is the packed parcel weight; it sets the delivery charge. Change stock in Inventory.</p>
          </section>

          <section className={box}>
            <h2 className={h2}>Food information</h2>
            <p className="-mt-2 mb-3 text-xs text-muted">Shown on the product page. Food sellers must show origin, ingredients and shelf life (Digital Commerce Guidelines 2021).</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  ["origin", "Origin", "যেমন: সুন্দরবন, খুলনা"],
                  ["ingredients", "Ingredients", "১০০% খাঁটি মধু"],
                  ["shelfLife", "Shelf life", "উৎপাদন থেকে ১২ মাস"],
                  ["storage", "Storage", "ঠান্ডা ও শুকনো জায়গায় রাখুন"],
                  ["bstiNumber", "BSTI licence no.", "If the product needs one"],
                ] as const
              ).map(([k, label, ph]) => (
                <label key={k} className="block">
                  <span className="label">{label}</span>
                  <input value={f[k]} onChange={(e) => set(k, e.target.value)} lang="bn" placeholder={ph} className="field text-sm" />
                </label>
              ))}
            </div>
          </section>

          <section className={box}>
            <h2 className={h2}>Search engines</h2>
            <div className="space-y-3">
              <label className="block">
                <span className="label">
                  Page title <span className="font-normal text-muted">({f.seoTitle.length}/70)</span>
                </span>
                <input value={f.seoTitle} onChange={(e) => set("seoTitle", e.target.value)} maxLength={70} placeholder={f.name} className="field text-sm" />
              </label>
              <label className="block">
                <span className="label">
                  Description <span className="font-normal text-muted">({f.seoDescription.length}/170)</span>
                </span>
                <textarea value={f.seoDescription} onChange={(e) => set("seoDescription", e.target.value)} maxLength={170} rows={2} placeholder={f.shortDescription} className="field text-sm" />
              </label>
            </div>
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <section className={box}>
            <h2 className={h2}>Visibility</h2>
            <label className="flex items-start gap-2.5 text-sm">
              <input type="checkbox" checked={f.isActive} onChange={(e) => set("isActive", e.target.checked)} className="mt-0.5 size-4 accent-green" />
              <span>
                Live in the shop
                <span className="block text-xs text-muted">Untick to hide without deleting.</span>
              </span>
            </label>
            {!f.id && (
              <label className="mt-3 flex items-start gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={f.isCombo}
                  onChange={(e) => setF((s) => ({ ...s, isCombo: e.target.checked, variants: e.target.checked ? [{ ...s.variants[0], label: s.variants[0].label || "কম্বো প্যাক" }] : s.variants }))}
                  className="mt-0.5 size-4 accent-green"
                />
                <span>
                  This is a combo pack
                  <span className="block text-xs text-muted">Built from other products; their stock is used.</span>
                </span>
              </label>
            )}
            <label className="mt-3 block text-sm">
              <span className="label">Sort order</span>
              <input value={f.sortOrder} onChange={(e) => set("sortOrder", int(e.target.value))} inputMode="numeric" className="field py-2 text-sm" />
              <span className="mt-1 block text-xs text-muted">Lower numbers show first.</span>
            </label>
          </section>
          <section className={box}>
            <h2 className={h2}>Badges</h2>
            {(
              [
                ["isFeatured", "Featured", "Shown in featured sections"],
                ["isBestSeller", "Best seller", "Badge on the card"],
                ["isNew", "New", "Badge on the card"],
                ["freeDelivery", "Free delivery", "Delivery is free when the cart has this"],
              ] as const
            ).map(([k, label, hint]) => (
              <label key={k} className="mb-2.5 flex items-start gap-2.5 text-sm last:mb-0">
                <input type="checkbox" checked={f[k]} onChange={(e) => set(k, e.target.checked)} className="mt-0.5 size-4 accent-green" />
                <span>
                  {label}
                  <span className="block text-xs text-muted">{hint}</span>
                </span>
              </label>
            ))}
          </section>
          {f.id && (
            <section className={box}>
              <h2 className={h2}>Danger zone</h2>
              <ActionButton
                className="btn-ghost w-full text-sm text-red-700 hover:bg-red-50"
                action={deleteProductAction.bind(null, f.id)}
                redirectTo="/admin/products"
                confirm={{ title: `Delete ${f.name}?`, body: "Products with orders are hidden instead, because order records must be kept.", danger: true, confirmLabel: "Delete" }}
              >
                <Trash className="size-4" /> Delete product
              </ActionButton>
            </section>
          )}
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/95 backdrop-blur lg:left-60">
        <div className="mx-auto flex max-w-[1400px] items-center gap-3 px-3 py-3 sm:px-5 lg:px-8">
          {dirty ? (
            <span className="flex items-center gap-1.5 text-sm text-orange-dark">
              <TriangleAlert className="size-4" /> Unsaved changes
            </span>
          ) : (
            <span className="text-sm text-muted">{f.id ? "All changes saved" : "New product"}</span>
          )}
          <button type="button" onClick={() => router.push("/admin/products")} className="btn-ghost ml-auto text-sm">
            Back
          </button>
          <button type="button" onClick={save} disabled={pending || (!dirty && !!f.id) || uploading > 0} className="btn-green text-sm">
            {pending && <LoaderCircle className="size-4 animate-spin" />} {f.id ? "Save" : "Create product"}
          </button>
        </div>
      </div>
    </div>
  );
}
