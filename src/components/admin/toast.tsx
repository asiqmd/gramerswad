"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { CircleCheck, CircleX, X } from "lucide-react";

type Toast = { id: number; ok: boolean; message: string };
type ToastStore = { toasts: Toast[]; push: (t: Omit<Toast, "id">) => void; dismiss: (id: number) => void };

let seq = 0;
export const useToasts = create<ToastStore>((set) => ({
  toasts: [],
  push: (t) => set((s) => ({ toasts: [...s.toasts.slice(-3), { ...t, id: ++seq }] })),
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

export const toast = (ok: boolean, message: string) => useToasts.getState().push({ ok, message });

function Item({ t }: { t: Toast }) {
  const dismiss = useToasts((s) => s.dismiss);
  useEffect(() => {
    const h = setTimeout(() => dismiss(t.id), t.ok ? 3500 : 7000);
    return () => clearTimeout(h);
  }, [t, dismiss]);
  return (
    <div
      role={t.ok ? "status" : "alert"}
      className={`animate-fade pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm shadow-pop ${
        t.ok ? "border-emerald-200 bg-white text-ink" : "border-red-200 bg-red-50 text-red-900"
      }`}
    >
      {t.ok ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" /> : <CircleX className="mt-0.5 size-4 shrink-0 text-red-600" />}
      <p className="flex-1 leading-snug whitespace-pre-line">{t.message}</p>
      <button onClick={() => dismiss(t.id)} className="-m-1 rounded p-1 text-muted hover:bg-black/5" aria-label="Dismiss">
        <X className="size-3.5" />
      </button>
    </div>
  );
}

export function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  return (
    <div aria-live="polite" className="pointer-events-none fixed right-4 bottom-4 z-[100] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2">
      {toasts.map((t) => (
        <Item key={t.id} t={t} />
      ))}
    </div>
  );
}
