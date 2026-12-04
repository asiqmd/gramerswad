"use client";

import { useState } from "react";
import { FormDialog } from "@/components/admin/forms";
import type { Result } from "@/components/admin/forms";

export function AdjustDialog({ action, label, onHand, reserved }: { action: (fd: FormData) => Promise<Result>; label: string; onHand: number; reserved: number }) {
  return (
    <FormDialog trigger="Adjust" triggerClass="btn-ghost px-2 py-1 text-xs text-green" title={`Stock: ${label}`} action={action}>
      <AdjustFields onHand={onHand} reserved={reserved} />
    </FormDialog>
  );
}

function AdjustFields({ onHand, reserved }: { onHand: number; reserved: number }) {
  const [mode, setMode] = useState("restock");
  const [qty, setQty] = useState("");
  const n = Number.parseInt(qty, 10) || 0;
  const after = mode === "restock" ? onHand + n : mode === "remove" ? onHand - n : qty ? n : onHand;
  return (
    <>
      <p className="text-sm text-muted">
        On hand <b className="text-ink">{onHand}</b> · reserved for open orders <b className="text-ink">{reserved}</b> · available <b className="text-ink">{onHand - reserved}</b>
      </p>
      <fieldset className="grid grid-cols-3 gap-2">
        <legend className="label">What happened?</legend>
        {[
          ["restock", "New stock arrived"],
          ["remove", "Remove (damaged, lost)"],
          ["set", "Set after a count"],
        ].map(([v, l]) => (
          <label key={v} className={`cursor-pointer rounded-lg border px-2.5 py-2 text-center text-xs ${mode === v ? "border-green bg-green-50 font-medium text-green" : "border-line"}`}>
            <input type="radio" name="mode" value={v} checked={mode === v} onChange={() => setMode(v)} className="sr-only" />
            {l}
          </label>
        ))}
      </fieldset>
      <label className="block">
        <span className="label">{mode === "set" ? "Counted on the shelf" : "Quantity"}</span>
        <input name="quantity" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ""))} inputMode="numeric" required autoFocus className="field text-sm" />
      </label>
      <label className="block">
        <span className="label">Note {mode === "restock" && <span className="font-normal text-muted">(optional: supplier, batch)</span>}</span>
        <input name="note" required={mode !== "restock"} maxLength={200} className="field text-sm" />
      </label>
      <p className={`text-sm ${after < reserved ? "font-medium text-red-700" : "text-muted"}`}>
        After: {after} on hand{after < reserved ? ` — can't go below the ${reserved} reserved for open orders` : ""}
      </p>
    </>
  );
}
