"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

type Slide = { id: number; title: string; subtitle: string | null; image: string; link: string | null };

export function HeroSlider({ slides }: { slides: Slide[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const touch = useRef<number | null>(null);
  const n = slides.length;
  const go = useCallback((k: number) => setI(((k % n) + n) % n), [n]);

  useEffect(() => {
    if (n < 2 || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % n), 5500);
    return () => clearInterval(t);
  }, [n, paused]);

  if (!n) return null;
  return (
    <section
      className="relative h-full overflow-hidden rounded-xl bg-green"
      aria-roledescription="carousel"
      aria-label="অফার"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current == null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        if (Math.abs(dx) > 40) go(i + (dx < 0 ? 1 : -1));
        touch.current = null;
      }}
    >
      {slides.map((s, k) => (
        <div
          key={s.id}
          className={`absolute inset-0 transition-opacity duration-700 ${k === i ? "opacity-100" : "pointer-events-none opacity-0"}`}
          aria-hidden={k !== i}
          role="group"
          aria-roledescription="slide"
        >
          <Image src={s.image} alt="" fill priority={k === 0} sizes="(min-width:1024px) 66vw, 100vw" className="object-cover" />
          <div className="absolute inset-0 bg-gradient-to-r from-ink/75 via-ink/35 to-transparent" />
          <div className="absolute inset-y-0 left-0 flex max-w-[78%] flex-col justify-center gap-2 p-5 sm:max-w-[60%] sm:gap-3 sm:p-10">
            <h2 className="text-xl leading-tight font-extrabold text-white sm:text-4xl">{s.title}</h2>
            {s.subtitle && <p className="text-sm text-cream/90 sm:text-lg">{s.subtitle}</p>}
            {s.link && (
              <Link href={s.link} tabIndex={k === i ? 0 : -1} className="btn-orange mt-1 w-fit px-4 py-2 text-sm sm:px-6 sm:py-3 sm:text-base">
                এখনই দেখুন
              </Link>
            )}
          </div>
        </div>
      ))}
      {n > 1 && (
        <>
          <button onClick={() => go(i - 1)} className="absolute right-14 bottom-3 hidden size-9 place-items-center rounded-full bg-white/85 text-ink hover:bg-white sm:grid" aria-label="আগের স্লাইড">
            <ChevronLeft className="size-5" />
          </button>
          <button onClick={() => go(i + 1)} className="absolute right-3 bottom-3 hidden size-9 place-items-center rounded-full bg-white/85 text-ink hover:bg-white sm:grid" aria-label="পরের স্লাইড">
            <ChevronRight className="size-5" />
          </button>
          <div className="absolute bottom-5 left-5 flex gap-1.5 sm:left-10">
            {slides.map((s, k) => (
              <button
                key={s.id}
                onClick={() => go(k)}
                className={`h-2 rounded-full transition-all ${k === i ? "w-6 bg-orange" : "w-2 bg-white/70"}`}
                aria-label={`স্লাইড ${k + 1}`}
                aria-current={k === i}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
