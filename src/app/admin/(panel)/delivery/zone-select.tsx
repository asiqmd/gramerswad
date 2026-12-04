"use client";

import { useState, useTransition } from "react";
import { LoaderCircle } from "lucide-react";
import { toast } from "@/components/admin/toast";
import type { Result } from "@/components/admin/forms";

export function ZoneSelect({ value, zones, action, allowInherit, label }: { value: number | null; zones: { id: number; name: string }[]; action: (zoneId: number | null) => Promise<Result>; allowInherit?: boolean; label: string }) {
  const [v, setV] = useState(value);
  const [pending, start] = useTransition();
  return (
    <span className="flex items-center gap-1.5">
      <select
        aria-label={label}
        value={v ?? ""}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value ? Number(e.target.value) : null;
          const prev = v;
          setV(next);
          start(async () => {
            const r = await action(next);
            toast(r.ok, r.message);
            if (!r.ok) setV(prev);
          });
        }}
        className="field w-auto py-1 text-xs"
      >
        {allowInherit && <option value="">Same as district</option>}
        {zones.map((z) => (
          <option key={z.id} value={z.id}>
            {z.name}
          </option>
        ))}
      </select>
      {pending && <LoaderCircle className="size-3.5 animate-spin text-muted" />}
    </span>
  );
}
