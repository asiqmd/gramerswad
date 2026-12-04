import Image from "next/image";
import Link from "next/link";
import { Check, CircleX, PackageCheck, RotateCcw } from "lucide-react";
import type { PublicOrder } from "@/lib/order-public";
import { STATUS_LABEL_BN, TRACK_STEPS } from "@/lib/order-status";
import { taka } from "@/lib/money";
import { bnDigits } from "@/lib/bn";

const BADGE_TONE: Partial<Record<PublicOrder["status"], string>> = {
  DELIVERED: "bg-green-50 text-green",
  PARTIAL_DELIVERED: "bg-green-50 text-green",
  CANCELLED: "bg-stone-100 text-muted",
  RETURNED: "bg-stone-100 text-muted",
  RETURNING: "bg-stone-100 text-muted",
};

export function StatusBadge({ status }: { status: PublicOrder["status"] }) {
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${BADGE_TONE[status] ?? "bg-orange-50 text-orange-dark"}`}>
      {STATUS_LABEL_BN[status]}
    </span>
  );
}

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("bn-BD", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Dhaka" });

export function Timeline({ o }: { o: PublicOrder }) {
  const off = ["CANCELLED", "RETURNED", "RETURNING"].includes(o.status);
  if (off) {
    const Icon = o.status === "CANCELLED" ? CircleX : RotateCcw;
    return (
      <div className="flex items-center gap-3 rounded-lg bg-stone-100 p-4">
        <Icon className="size-6 text-muted" aria-hidden />
        <div>
          <p className="font-semibold">{STATUS_LABEL_BN[o.status]}</p>
          {o.reached[o.status] && <p className="text-sm text-muted">{fmt(o.reached[o.status]!)}</p>}
        </div>
      </div>
    );
  }
  const current = o.status === "ON_HOLD" ? "CONFIRMED" : o.status === "PARTIAL_DELIVERED" ? "DELIVERED" : o.status;
  const idx = TRACK_STEPS.indexOf(current);
  return (
    <ol className="grid grid-cols-5 gap-1" aria-label="অর্ডারের অবস্থা">
      {TRACK_STEPS.map((s, i) => {
        const done = i <= idx;
        return (
          <li key={s} className="relative flex flex-col items-center text-center" aria-current={i === idx ? "step" : undefined}>
            {i > 0 && <span className={`absolute top-4 right-1/2 h-0.5 w-full -translate-y-1/2 ${i <= idx ? "bg-green" : "bg-line"}`} aria-hidden />}
            <span className={`relative z-10 grid size-8 place-items-center rounded-full border-2 ${done ? "border-green bg-green text-white" : "border-line bg-white text-muted"}`}>
              {done ? <Check className="size-4" aria-hidden /> : <span className="text-xs">{bnDigits(i + 1)}</span>}
            </span>
            <span className={`mt-1.5 text-[11px] leading-tight sm:text-xs ${done ? "font-semibold text-ink" : "text-muted"}`}>{STATUS_LABEL_BN[s]}</span>
            {o.reached[s] && <span className="text-[10px] text-muted sm:text-[11px]">{fmt(o.reached[s]!)}</span>}
          </li>
        );
      })}
    </ol>
  );
}

export function OrderDetails({ o }: { o: PublicOrder }) {
  return (
    <div className="space-y-4">
      <div className="card p-4 sm:p-5">
        <Timeline o={o} />
        {o.status === "ON_HOLD" && <p className="mt-3 text-sm text-orange-dark">অর্ডারটি সাময়িকভাবে অপেক্ষায় আছে। আমরা আপনার সাথে যোগাযোগ করব।</p>}
        {o.status === "PARTIAL_DELIVERED" && <p className="mt-3 text-sm text-muted">অর্ডারের কিছু পণ্য ডেলিভারি হয়েছে।</p>}
        {o.tracking && (
          <p className="mt-4 flex flex-wrap items-center gap-2 rounded-lg bg-green-50 p-3 text-sm">
            <PackageCheck className="size-5 text-green" aria-hidden />
            কুরিয়ার ট্র্যাকিং কোড: <b className="font-mono">{o.tracking.code}</b>
            {o.tracking.url && (
              <a href={o.tracking.url} target="_blank" rel="noopener noreferrer" className="text-green underline">
                কুরিয়ারে দেখুন
              </a>
            )}
          </p>
        )}
      </div>
      <div className="grid gap-4 md:grid-cols-[1fr_320px]">
        <div className="card">
          <h2 className="border-b border-line px-4 py-3 font-bold">পণ্যসমূহ</h2>
          <ul className="divide-y divide-line">
            {o.items.map((i) => (
              <li key={i.id} className="flex items-center gap-3 px-4 py-3">
                <span className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-cream">{i.image && <Image src={i.image} alt="" fill sizes="56px" className="object-cover" />}</span>
                <div className="min-w-0 flex-1">
                  <Link href={`/products/${i.slug}`} className="line-clamp-1 font-semibold hover:text-green">
                    {i.name}
                  </Link>
                  <p className="text-sm text-muted">
                    {i.label} · {taka(i.unitPrice)} × {bnDigits(i.quantity)}
                  </p>
                </div>
                <span className="font-semibold">{taka(i.lineTotal)}</span>
              </li>
            ))}
          </ul>
          <dl className="space-y-1.5 border-t border-line px-4 py-3 text-[15px]">
            <div className="flex justify-between">
              <dt className="text-muted">সাবটোটাল</dt>
              <dd>{taka(o.subtotal)}</dd>
            </div>
            {o.discount > 0 && (
              <div className="flex justify-between text-green">
                <dt>ছাড়{o.couponCode ? ` (${o.couponCode})` : ""}</dt>
                <dd>−{taka(o.discount)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-muted">ডেলিভারি চার্জ</dt>
              <dd>{o.deliveryFee ? taka(o.deliveryFee) : "ফ্রি"}</dd>
            </div>
            <div className="flex justify-between border-t border-line pt-2 text-lg font-bold">
              <dt>ডেলিভারির সময় দেবেন</dt>
              <dd className="text-orange-dark">{taka(o.total)}</dd>
            </div>
          </dl>
        </div>
        <div className="card space-y-2 p-4 text-[15px]">
          <h2 className="font-bold">ডেলিভারি ঠিকানা</h2>
          <p>{o.customerName}</p>
          <p className="text-muted">{bnDigits(o.customerPhone)}</p>
          <p className="text-muted">{o.address}</p>
          <p className="text-sm text-muted">এলাকা: {o.zoneName}</p>
          {o.note && <p className="text-sm">নির্দেশনা: {o.note}</p>}
          <p className="pt-2 text-sm font-semibold text-green">পেমেন্ট: ক্যাশ অন ডেলিভারি</p>
        </div>
      </div>
    </div>
  );
}
