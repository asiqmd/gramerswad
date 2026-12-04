"use client";

import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Search } from "lucide-react";
import { searchSuggest } from "@/app/(shop)/search-actions";
import { taka } from "@/lib/money";

type Hit = Awaited<ReturnType<typeof searchSuggest>>[number];

export function SearchBox({ className = "" }: { className?: string }) {
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [found, setHits] = useState<Hit[]>([]);
  const hits = q.trim().length >= 2 ? found : [];
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [, start] = useTransition();
  const router = useRouter();
  const listId = useId();
  const wrap = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const t = setTimeout(() => start(async () => setHits(await searchSuggest(term))), 180);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const go = (slug?: string) => {
    setOpen(false);
    if (slug) router.push(`/products/${slug}`);
    else if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`);
  };

  return (
    <form
      ref={wrap}
      role="search"
      className={`relative ${className}`}
      onSubmit={(e) => {
        e.preventDefault();
        go(active >= 0 ? hits[active]?.slug : undefined);
      }}
    >
      <label htmlFor={`${listId}-input`} className="sr-only">
        পণ্য খুঁজুন
      </label>
      <input
        id={`${listId}-input`}
        type="search"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(hits.length - 1, a + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(-1, a - 1));
          } else if (e.key === "Escape") setOpen(false);
        }}
        placeholder="মধু, গুড়, সরিষার তেল খুঁজুন…"
        autoComplete="off"
        role="combobox"
        aria-expanded={open && hits.length > 0}
        aria-controls={listId}
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        className="h-11 w-full rounded-lg border border-line bg-white pr-12 pl-4 text-[15px] outline-none placeholder:text-muted/70 focus:border-green focus:ring-2 focus:ring-green/15"
      />
      <button type="submit" className="absolute top-1 right-1 grid h-9 w-10 place-items-center rounded-md bg-green text-white hover:bg-green-dark" aria-label="খুঁজুন">
        <Search className="size-4.5" />
      </button>
      {open && hits.length > 0 && (
        <ul id={listId} role="listbox" className="absolute top-full right-0 left-0 z-40 mt-1 overflow-hidden rounded-lg border border-line bg-white shadow-pop">
          {hits.map((h, i) => (
            <li key={h.slug} id={`${listId}-${i}`} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => go(h.slug)}
                className={`flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-cream ${i === active ? "bg-cream" : ""}`}
              >
                <span className="relative size-10 shrink-0 overflow-hidden rounded bg-cream">
                  {h.image && <Image src={h.image} alt="" fill sizes="40px" className="object-cover" />}
                </span>
                <span className="flex-1 text-[15px]">{h.name}</span>
                <span className="text-sm font-semibold text-orange-dark">{taka(h.price)}</span>
              </button>
            </li>
          ))}
          <li>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => go()} className="w-full border-t border-line px-3 py-2 text-left text-sm text-green hover:bg-cream">
              “{q}” এর সব ফলাফল দেখুন
            </button>
          </li>
        </ul>
      )}
    </form>
  );
}
