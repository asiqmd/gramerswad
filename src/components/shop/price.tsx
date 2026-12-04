import { savePercent, taka } from "@/lib/money";
import { bnDigits } from "@/lib/bn";

export function Price({ price, compareAt, size = "md" }: { price: number; compareAt?: number | null; size?: "sm" | "md" | "lg" }) {
  const save = savePercent(price, compareAt);
  const main = size === "lg" ? "text-2xl sm:text-3xl" : size === "sm" ? "text-[15px]" : "text-lg";
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2">
      <span className={`${main} font-bold text-orange-dark`}>{taka(price)}</span>
      {save > 0 && compareAt ? (
        <>
          <s className="text-sm text-muted" aria-label={`আগের দাম ${taka(compareAt)}`}>
            {taka(compareAt)}
          </s>
          {size === "lg" && <span className="rounded bg-green-50 px-1.5 py-0.5 text-sm font-semibold text-green">{bnDigits(save)}% সাশ্রয়</span>}
        </>
      ) : null}
    </span>
  );
}

export function Badges({ p, className = "" }: { p: { isNew?: boolean; isBestSeller?: boolean; freeDelivery?: boolean; save?: number }; className?: string }) {
  const items: { text: string; cls: string }[] = [];
  if (p.save && p.save > 0) items.push({ text: `${bnDigits(p.save)}% ছাড়`, cls: "bg-orange text-white" });
  if (p.isBestSeller) items.push({ text: "বেস্ট সেলার", cls: "bg-green text-white" });
  if (p.isNew) items.push({ text: "নতুন", cls: "bg-leaf text-white" });
  if (p.freeDelivery) items.push({ text: "ফ্রি ডেলিভারি", cls: "bg-white text-green ring-1 ring-green/30" });
  if (!items.length) return null;
  return (
    <div className={`flex flex-col items-start gap-1 ${className}`}>
      {items.slice(0, 3).map((b) => (
        <span key={b.text} className={`rounded-md px-1.5 py-0.5 text-[11px] leading-4 font-semibold ${b.cls}`}>
          {b.text}
        </span>
      ))}
    </div>
  );
}
