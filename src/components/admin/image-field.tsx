"use client";

import { useRef, useState } from "react";
import { ImagePlus, LoaderCircle, X } from "lucide-react";
import { uploadImage } from "./upload";
import { toast } from "./toast";

/** Uploads an image and keeps its URL in a hidden input, so it posts with the form. */
export function ImageField({ name, folder, defaultValue, label = "Image", aspect = "aspect-square", hint }: { name: string; folder: "products" | "banners" | "categories" | "brands" | "landing"; defaultValue?: string | null; label?: string; aspect?: string; hint?: string }) {
  const [url, setUrl] = useState(defaultValue ?? "");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div>
      <span className="label">{label}</span>
      <input type="hidden" name={name} value={url} />
      <div className={`relative w-full max-w-xs overflow-hidden rounded-lg border border-dashed border-line bg-stone-50 ${aspect}`}>
        {url ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" className="size-full object-cover" />
            <button type="button" onClick={() => setUrl("")} className="absolute top-1.5 right-1.5 rounded bg-white/90 p-1 text-red-700 shadow" aria-label="Remove image">
              <X className="size-3.5" />
            </button>
          </>
        ) : (
          <button type="button" onClick={() => input.current?.click()} className="flex size-full flex-col items-center justify-center gap-1 text-sm text-muted hover:text-green">
            {busy ? <LoaderCircle className="size-6 animate-spin" /> : <ImagePlus className="size-6" />}
            {busy ? "Uploading…" : "Upload image"}
          </button>
        )}
      </div>
      {url && (
        <button type="button" onClick={() => input.current?.click()} className="mt-1 text-xs text-green hover:underline">
          Replace
        </button>
      )}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setBusy(true);
          try {
            setUrl(await uploadImage(file, folder));
          } catch (err) {
            toast(false, (err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}
