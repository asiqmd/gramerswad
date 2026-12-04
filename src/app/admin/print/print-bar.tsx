"use client";

import { useEffect } from "react";
import { Printer } from "lucide-react";

export function PrintBar({ count, type }: { count: number; type: string }) {
  useEffect(() => {
    const h = setTimeout(() => window.print(), 400);
    return () => clearTimeout(h);
  }, []);
  return (
    <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-white px-4 py-2 text-sm print:hidden">
      <span className="font-medium">
        {count} {type === "label" ? "label" : "invoice"}
        {count === 1 ? "" : "s"}
      </span>
      <button onClick={() => window.print()} className="btn-green ml-auto py-1.5 text-sm">
        <Printer className="size-4" /> Print
      </button>
    </div>
  );
}
