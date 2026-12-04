import type { Metadata } from "next";
import { requireStaff } from "@/lib/session";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { takaEn } from "@/lib/money";
import { Mark } from "@/components/shop/logo";
import { SEARCH_PARAM } from "@/components/admin/ui";
import { PrintBar } from "./print-bar";

export const metadata: Metadata = { title: "Print" };

export default async function PrintPage({ searchParams }: PageProps<"/admin/print">) {
  await requireStaff();
  const sp = await searchParams;
  const type = SEARCH_PARAM(sp.type) === "label" ? "label" : "invoice";
  const ids = SEARCH_PARAM(sp.ids)
    .split(",")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, 500);
  const [orders, s] = await Promise.all([
    db.order.findMany({ where: { id: { in: ids } }, include: { items: { orderBy: { id: "asc" } }, shipment: true }, orderBy: { createdAt: "asc" } }),
    getSettings(),
  ]);

  return (
    <div className="min-h-screen bg-stone-100 print:bg-white">
      <PrintBar count={orders.length} type={type} />
      <style>{type === "label" ? "@page { size: 100mm 150mm; margin: 4mm; }" : "@page { size: A4; margin: 12mm; }"}</style>
      <div className={type === "label" ? "mx-auto flex flex-wrap justify-center gap-4 p-4 print:block print:p-0" : "mx-auto max-w-[210mm] space-y-4 p-4 print:space-y-0 print:p-0"}>
        {orders.map((o) =>
          type === "label" ? (
            <article key={o.id} className="flex h-[142mm] w-[92mm] break-after-page flex-col border border-black bg-white p-3 text-[11pt] leading-snug text-black print:mx-auto">
              <header className="flex items-center justify-between border-b border-black pb-2">
                <div className="flex items-center gap-1.5">
                  <Mark className="h-7 w-auto" />
                  <span className="font-bold">{s.storeName}</span>
                </div>
                <span className="font-mono text-[10pt]">{o.number}</span>
              </header>
              <section className="py-2">
                <p className="text-[9pt] font-semibold uppercase">To</p>
                <p className="text-[14pt] font-bold">{o.customerName}</p>
                <p className="font-mono text-[14pt] font-bold">{o.customerPhone}</p>
                <p className="mt-1">{o.addressLine}</p>
                <p className="font-semibold">{[o.thanaName, o.districtName].filter(Boolean).join(", ")}</p>
              </section>
              <section className="my-1 border-y-2 border-black py-2 text-center">
                <p className="text-[9pt] font-semibold uppercase">Cash on delivery — collect</p>
                <p className="text-[22pt] leading-none font-extrabold">{takaEn(o.codAmount)}</p>
              </section>
              {o.shipment?.trackingCode && (
                <p className="text-center font-mono text-[12pt]">
                  {o.shipment.provider.toUpperCase()} · {o.shipment.trackingCode}
                  {o.shipment.consignmentId ? ` · CID ${o.shipment.consignmentId}` : ""}
                </p>
              )}
              <section className="mt-1 flex-1 overflow-hidden text-[9pt]">
                {o.items.map((i) => (
                  <p key={i.id} className="truncate">
                    {i.quantity} × {i.sku} — {i.productName} ({i.variantLabel})
                  </p>
                ))}
              </section>
              {o.note && <p className="border-t border-black pt-1 text-[9pt]">Note: {o.note}</p>}
              <footer className="mt-1 border-t border-black pt-1 text-[8pt]">
                From: {s.companyName || s.storeName}
                {s.hotline ? ` · ${s.hotline}` : ""}
                {s.address ? ` · ${s.address}` : ""}
                <br />
                Fragile: glass jars and liquids. Handle with care.
              </footer>
            </article>
          ) : (
            <article key={o.id} className="break-after-page bg-white p-8 text-[10.5pt] text-black shadow-card print:p-0 print:shadow-none">
              <header className="flex items-start justify-between gap-6 border-b-2 border-green pb-4">
                <div className="flex items-center gap-3">
                  <Mark className="h-12 w-auto" />
                  <div>
                    <p className="text-[16pt] font-bold text-green" style={{ fontFamily: "var(--font-mark)" }}>
                      {s.storeName}
                    </p>
                    <p className="text-[9pt] text-stone-600">
                      {[s.companyName, s.address, s.hotline, s.email].filter(Boolean).join(" · ") || "gramerswad.com"}
                    </p>
                    {(s.tradeLicense || s.tin || s.dbid) && (
                      <p className="text-[8pt] text-stone-500">
                        {[s.tradeLicense && `Trade licence ${s.tradeLicense}`, s.tin && `TIN ${s.tin}`, s.dbid && `DBID ${s.dbid}`].filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-[14pt] font-bold">INVOICE</p>
                  <p className="font-mono">{o.number}</p>
                  <p className="text-[9pt] text-stone-600">{o.createdAt.toLocaleDateString("en-GB", { timeZone: "Asia/Dhaka", day: "numeric", month: "long", year: "numeric" })}</p>
                </div>
              </header>
              <section className="grid grid-cols-2 gap-6 py-4">
                <div>
                  <p className="text-[8pt] font-semibold text-stone-500 uppercase">Deliver to</p>
                  <p className="font-semibold">{o.customerName}</p>
                  <p className="font-mono">{o.customerPhone}</p>
                  <p>{o.addressLine}</p>
                  <p>{[o.thanaName, o.districtName].filter(Boolean).join(", ")}</p>
                </div>
                <div className="text-right">
                  <p className="text-[8pt] font-semibold text-stone-500 uppercase">Payment</p>
                  <p className="font-semibold">Cash on delivery</p>
                  {o.shipment?.trackingCode && (
                    <>
                      <p className="mt-2 text-[8pt] font-semibold text-stone-500 uppercase">Courier</p>
                      <p className="font-mono">
                        {o.shipment.provider} · {o.shipment.trackingCode}
                      </p>
                    </>
                  )}
                </div>
              </section>
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-y border-stone-300 text-[9pt] text-stone-600">
                    <th className="py-1.5 font-medium">Item</th>
                    <th className="py-1.5 font-medium">SKU</th>
                    <th className="py-1.5 text-right font-medium">Price</th>
                    <th className="py-1.5 text-right font-medium">Qty</th>
                    <th className="py-1.5 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {o.items.map((i) => (
                    <tr key={i.id} className="border-b border-stone-200">
                      <td className="py-1.5 pr-2">
                        {i.productName} <span className="text-stone-500">({i.variantLabel})</span>
                      </td>
                      <td className="py-1.5 font-mono text-[9pt]">{i.sku}</td>
                      <td className="py-1.5 text-right tabular-nums">{takaEn(i.unitPrice)}</td>
                      <td className="py-1.5 text-right tabular-nums">{i.quantity}</td>
                      <td className="py-1.5 text-right tabular-nums">{takaEn(i.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <dl className="mt-3 ml-auto w-64 space-y-1">
                <div className="flex justify-between">
                  <dt>Subtotal</dt>
                  <dd className="tabular-nums">{takaEn(o.subtotal)}</dd>
                </div>
                {o.discount > 0 && (
                  <div className="flex justify-between">
                    <dt>Discount{o.couponCode ? ` (${o.couponCode})` : ""}</dt>
                    <dd className="tabular-nums">−{takaEn(o.discount)}</dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt>Delivery</dt>
                  <dd className="tabular-nums">{o.deliveryFee ? takaEn(o.deliveryFee) : "Free"}</dd>
                </div>
                <div className="flex justify-between border-t-2 border-black pt-1 text-[12pt] font-bold">
                  <dt>Amount due (COD)</dt>
                  <dd className="tabular-nums">{takaEn(o.codAmount)}</dd>
                </div>
              </dl>
              {o.note && <p className="mt-4 text-[9pt]">Customer note: {o.note}</p>}
              <footer className="mt-8 border-t border-stone-300 pt-3 text-center text-[9pt] text-stone-600">
                গ্রামের স্বাদ থেকে কেনার জন্য ধন্যবাদ! পণ্য হাতে পেয়ে দেখে নিন, তারপর টাকা দিন। কোনো সমস্যা হলে ৭২ ঘণ্টার মধ্যে জানান{s.hotline ? `: ${s.hotline}` : ""}।
              </footer>
            </article>
          ),
        )}
        {!orders.length && <p className="p-10 text-center text-muted">No orders selected.</p>}
      </div>
    </div>
  );
}
