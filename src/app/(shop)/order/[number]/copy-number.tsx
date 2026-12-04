"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

export function CopyNumber({ number }: { number: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(number);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {}
      }}
      className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 font-mono font-bold text-ink ring-1 ring-line hover:ring-green"
      aria-label={`অর্ডার নম্বর ${number} কপি করুন`}
    >
      {number} {copied ? <Check className="size-3.5 text-green" /> : <Copy className="size-3.5 text-muted" />}
    </button>
  );
}
