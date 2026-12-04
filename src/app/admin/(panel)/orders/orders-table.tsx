"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { CheckCheck, LoaderCircle, Package, PackageCheck, Printer, Truck, X, Inbox } from "lucide-react";
import type { OrderStatus } from "@/generated/prisma/enums";
import { STATUS_LABEL_EN, STATUS_TONE } from "@/lib/order-status";
import { takaEn } from "@/lib/money";
import { RISK_LABEL, SOURCE_LABEL, handoverLeft, CANCEL_REASONS } from "@/lib/admin/labels";
import { toast } from "@/components/admin/toast";
import { ConfirmDialog } from "@/components/admin/forms";
import { bulkBookAction, bulkTransitionAction } from "./actions";

export type OrderRow = {
  id: number;
  number: string;
  status: OrderStatus;
  createdAt: string;
  handoverFrom: string;
  name: string;
  phone: string;
  area: string;
  zone: string;
  items: number;
  total: number;
  risk: string[];
  source: string;
  tracking: string | null;
  courierStatus: string | null;
};

function when(iso: string) {
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  const rel = mins < 60 ? `${Math.max(mins, 0)}m ago` : mins < 48 * 60 ? `${Math.round(mins / 60)}h ago` : null;
  return rel ?? d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Dhaka" });
}

function Handover({ row }: { row: OrderRow }) {
  if (!["PENDING", "CONFIRMED", "PACKED", "ON_HOLD"].includes(row.status)) return null;
  const h = handoverLeft(row.handoverFrom);
  const cls = h < 0 ? "text-red-700 font-semibold" : h < 12 ? "text-orange-dark font-medium" : "text-muted";
  return <span className={`block text-[11px] ${cls}`}>{h < 0 ? `Handover ${-h}h late` : `${h}h to hand over`}</span>;
}

type Bulk = "CONFIRMED" | "PACKED" | "BOOK" | "CANCELLED";

export function OrdersTable({ rows, emptyText }: { rows: OrderRow[]; tab?: string; emptyText: string }) {
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [pending, start] = useTransition();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const visible = useMemo(() => new Set(rows.map((r) => r.id)), [rows]);
  const chosen = [...selected].filter((id) => visible.has(id));
  const chosenRows = rows.filter((r) => selected.has(r.id));
  const all = rows.length > 0 && chosen.length === rows.length;

  const toggle = (id: number) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const runBulk = (kind: Bulk, fd?: FormData) =>
    start(async () => {
      const reason = fd ? String(fd.get("reason") ?? "") : "";
      const r = kind === "BOOK" ? await bulkBookAction(chosen) : await bulkTransitionAction(chosen, kind, reason || undefined);
      toast(r.ok, r.message);
      if (r.ok) {
        setSelected(new Set());
        setConfirmCancel(false);
      }
    });

  const can = (s: OrderStatus[]) => chosenRows.some((r) => s.includes(r.status));

  if (!rows.length) {
    return (
      <div className="flex flex-col items-center gap-2 px-6 py-16 text-center text-muted">
        <Inbox className="size-10 text-kraft" aria-hidden />
        <p>{emptyText}</p>
      </div>
    );
  }

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="border-b border-line text-xs text-muted">
            <tr>
              <th className="w-10 py-2 pr-1 pl-4">
                <input
                  type="checkbox"
                  aria-label="Select all orders on this page"
                  className="size-4 accent-green"
                  checked={all}
                  ref={(el) => {
                    if (el) el.indeterminate = chosen.length > 0 && !all;
                  }}
                  onChange={() => setSelected(all ? new Set() : new Set(rows.map((r) => r.id)))}
                />
              </th>
              <th className="px-3 py-2 font-medium">Order</th>
              <th className="px-3 py-2 font-medium">Customer</th>
              <th className="px-3 py-2 font-medium">Delivery area</th>
              <th className="px-3 py-2 text-right font-medium">Total (COD)</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">Flags</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const on = selected.has(r.id);
              return (
                <tr key={r.id} className={`border-b border-line/70 last:border-0 ${on ? "bg-green-50" : "hover:bg-stone-50"}`}>
                  <td className="py-2.5 pr-1 pl-4 align-top">
                    <input type="checkbox" aria-label={`Select ${r.number}`} className="mt-1 size-4 accent-green" checked={on} onChange={() => toggle(r.id)} />
                  </td>
                  <td className="px-3 py-2.5 align-top">
                    <Link href={`/admin/orders/${r.number}`} className="font-mono text-[13px] font-semibold text-green hover:underline">
                      {r.number}
                    </Link>
                    <span className="block text-xs text-muted">
                      {when(r.createdAt)} · {r.items} item{r.items === 1 ? "" : "s"}
                      {r.source !== "web" && ` · ${SOURCE_LABEL[r.source] ?? r.source}`}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 align-top">
                    <span className="block max-w-48 truncate font-medium">{r.name}</span>
                    <a href={`tel:${r.phone}`} className="font-mono text-xs text-muted hover:text-green">
                      {r.phone}
                    </a>
                  </td>
                  <td className="px-3 py-2.5 align-top">
                    <span className="block max-w-56 truncate">{r.area}</span>
                    <span className="text-xs text-muted">{r.zone}</span>
                  </td>
                  <td className="px-3 py-2.5 text-right align-top font-semibold tabular-nums">{takaEn(r.total)}</td>
                  <td className="px-3 py-2.5 align-top">
                    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${STATUS_TONE[r.status]}`}>{STATUS_LABEL_EN[r.status]}</span>
                    <Handover row={r} />
                    {r.tracking && <span className="block font-mono text-[11px] text-muted">{r.tracking}{r.courierStatus ? ` · ${r.courierStatus.replace(/_/g, " ")}` : ""}</span>}
                  </td>
                  <td className="px-3 py-2.5 align-top">
                    <div className="flex max-w-52 flex-wrap gap-1">
                      {r.risk.map((f) => {
                        const meta = RISK_LABEL[f];
                        const tone = meta?.tone === "red" ? "bg-red-100 text-red-900" : meta?.tone === "amber" ? "bg-amber-100 text-amber-900" : "bg-stone-100 text-stone-700";
                        return (
                          <span key={f} title={meta?.hint} className={`rounded px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${tone}`}>
                            {meta?.label ?? f}
                          </span>
                        );
                      })}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {chosen.length > 0 && (
        <div className="sticky bottom-3 z-20 mx-3 mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-ink px-3 py-2 text-sm text-white shadow-pop print:hidden">
          <span className="mr-1 font-medium tabular-nums">{chosen.length} selected</span>
          {pending && <LoaderCircle className="size-4 animate-spin" aria-label="Working" />}
          {can(["PENDING", "ON_HOLD"]) && (
            <button disabled={pending} onClick={() => runBulk("CONFIRMED")} className="btn bg-white/10 px-2.5 py-1.5 text-sm hover:bg-white/20">
              <CheckCheck className="size-4" /> Confirm
            </button>
          )}
          {can(["CONFIRMED", "ON_HOLD"]) && (
            <button disabled={pending} onClick={() => runBulk("PACKED")} className="btn bg-white/10 px-2.5 py-1.5 text-sm hover:bg-white/20">
              <Package className="size-4" /> Mark packed
            </button>
          )}
          {can(["CONFIRMED", "PACKED"]) && (
            <button disabled={pending} onClick={() => runBulk("BOOK")} className="btn bg-orange px-2.5 py-1.5 text-sm hover:bg-orange-dark">
              <Truck className="size-4" /> Book courier
            </button>
          )}
          <a href={`/admin/print?type=invoice&ids=${chosen.join(",")}`} target="_blank" rel="noreferrer" className="btn bg-white/10 px-2.5 py-1.5 text-sm hover:bg-white/20">
            <Printer className="size-4" /> Invoices
          </a>
          <a href={`/admin/print?type=label&ids=${chosen.join(",")}`} target="_blank" rel="noreferrer" className="btn bg-white/10 px-2.5 py-1.5 text-sm hover:bg-white/20">
            <PackageCheck className="size-4" /> Labels
          </a>
          {can(["PENDING", "CONFIRMED", "PACKED", "ON_HOLD"]) && (
            <button disabled={pending} onClick={() => setConfirmCancel(true)} className="btn px-2.5 py-1.5 text-sm text-red-200 hover:bg-white/10">
              Cancel…
            </button>
          )}
          <button onClick={() => setSelected(new Set())} className="ml-auto rounded p-1.5 hover:bg-white/10" aria-label="Clear selection">
            <X className="size-4" />
          </button>
        </div>
      )}
      {confirmCancel && (
        <ConfirmDialog
          pending={pending}
          onCancel={() => setConfirmCancel(false)}
          onConfirm={(fd) => runBulk("CANCELLED", fd)}
          spec={{
            title: `Cancel ${chosen.length} order${chosen.length === 1 ? "" : "s"}?`,
            body: "Reserved stock goes back on sale. Orders that already shipped are skipped. This can't be undone.",
            confirmLabel: "Cancel orders",
            danger: true,
            fields: (
              <label className="block text-sm">
                <span className="label">Reason</span>
                <select name="reason" className="field" defaultValue={CANCEL_REASONS[0]}>
                  {CANCEL_REASONS.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
            ),
          }}
        />
      )}
    </>
  );
}
