"use client";

import Image from "next/image";
import { useRef, useState } from "react";

export function Gallery({ images, name }: { images: { url: string; alt: string }[]; name: string }) {
  const [i, setI] = useState(0);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const touch = useRef<number | null>(null);
  const list = images.length ? images : [{ url: "/brand/mark-full-square.svg", alt: name }];
  const cur = list[Math.min(i, list.length - 1)];
  return (
    <div className="flex flex-col gap-3">
      <div
        className="relative aspect-square overflow-hidden rounded-xl border border-line bg-cream"
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
        }}
        onMouseLeave={() => setZoom(null)}
        onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touch.current == null) return;
          const dx = e.changedTouches[0].clientX - touch.current;
          if (Math.abs(dx) > 40) setI((x) => (x + (dx < 0 ? 1 : -1) + list.length) % list.length);
          touch.current = null;
        }}
      >
        <Image
          src={cur.url}
          alt={cur.alt}
          fill
          priority
          sizes="(min-width:1024px) 560px, 100vw"
          className="object-cover transition-transform duration-200"
          style={zoom ? { transform: "scale(1.8)", transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
        />
        {list.length > 1 && (
          <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1.5 sm:hidden">
            {list.map((_, k) => (
              <span key={k} className={`h-1.5 rounded-full ${k === i ? "w-5 bg-green" : "w-1.5 bg-ink/30"}`} />
            ))}
          </div>
        )}
      </div>
      {list.length > 1 && (
        <div className="hidden gap-2 sm:flex">
          {list.map((img, k) => (
            <button
              key={img.url}
              onClick={() => setI(k)}
              className={`relative size-18 overflow-hidden rounded-lg border-2 bg-cream ${k === i ? "border-green" : "border-transparent hover:border-line"}`}
              aria-label={`ছবি ${k + 1}`}
              aria-current={k === i}
            >
              <Image src={img.url} alt="" fill sizes="72px" className="object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
