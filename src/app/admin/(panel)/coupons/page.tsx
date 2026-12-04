import type { Metadata } from "next";
import { Plus, Pencil, Trash, Ticket } from "lucide-react";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { takaEn } from "@/lib/money";
import { PageHeader, Pill, fmtDate } from "@/components/admin/ui";
import { ActionButton, FormDialog } from "@/components/admin/forms";
import { deleteCouponAction, saveCouponAction, toggleCouponAction } from "./actions";
import { CouponFields } from "./coupon-fields";

export const metadata: Metadata = { title: "Coupons" };

const ymd = (d: Date | null) => (d ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(d) : "");

export default async function CouponsPage() {
  await requireStaff(["OWNER", "MANAGER"]);
  const coupons = await db.coupon.findMany({ orderBy: [{ isActive: "desc" }, { createdAt: "desc" }] });
  const now = new Date();
  return (
    <>
      <PageHeader
        title="Coupons"
        subtitle="Customers type the code at checkout. Cancelled orders give their use back."
        actions={
          <FormDialog trigger={<><Plus className="size-4" /> New coupon</>} triggerClass="btn-green text-sm" title="New coupon" action={saveCouponAction.bind(null, null)} submitLabel="Create">
            <CouponFields />
          </FormDialog>
        }
      />
      <div className="overflow-x-auto rounded-xl border border-line bg-white">
        {coupons.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-16 text-center text-muted">
            <Ticket className="size-10 text-kraft" /> No coupons yet.
          </div>
        ) : (
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-line text-xs text-muted">
              <tr>
                <th className="px-4 py-2 font-medium">Code</th>
                <th className="px-3 py-2 font-medium">Discount</th>
                <th className="px-3 py-2 font-medium">Rules</th>
                <th className="px-3 py-2 text-right font-medium">Used</th>
                <th className="px-3 py-2 font-medium">Dates</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {coupons.map((c) => {
                const expired = c.endsAt && c.endsAt < now;
                const upcoming = c.startsAt && c.startsAt > now;
                const usedUp = c.usageLimit != null && c.usedCount >= c.usageLimit;
                return (
                  <tr key={c.id} className={`border-b border-line/70 last:border-0 ${c.isActive ? "" : "text-muted"}`}>
                    <td className="px-4 py-2.5">
                      <span className="font-mono font-semibold">{c.code}</span>
                      {c.description && <span className="block text-xs text-muted">{c.description}</span>}
                    </td>
                    <td className="px-3 py-2.5">{c.type === "FIXED" ? `${takaEn(c.value)} off` : c.type === "PERCENT" ? `${c.value}% off${c.maxDiscount ? ` (max ${takaEn(c.maxDiscount)})` : ""}` : "Free delivery"}</td>
                    <td className="px-3 py-2.5 text-xs text-muted">
                      {c.minSubtotal ? `Min ${takaEn(c.minSubtotal)}` : "No minimum"}
                      {c.perCustomerLimit ? ` · ${c.perCustomerLimit}× per customer` : ""}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {c.usedCount}
                      {c.usageLimit ? <span className="text-muted"> / {c.usageLimit}</span> : null}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-muted">{c.startsAt || c.endsAt ? `${c.startsAt ? fmtDate(c.startsAt, false) : "now"} – ${c.endsAt ? fmtDate(c.endsAt, false) : "no end"}` : "Always"}</td>
                    <td className="px-3 py-2.5">
                      {!c.isActive ? <Pill>Off</Pill> : expired ? <Pill tone="red">Expired</Pill> : usedUp ? <Pill tone="amber">Used up</Pill> : upcoming ? <Pill tone="sky">Scheduled</Pill> : <Pill tone="green">Active</Pill>}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <ActionButton className="btn-ghost px-2 py-1 text-xs" action={toggleCouponAction.bind(null, c.id)}>
                        {c.isActive ? "Turn off" : "Turn on"}
                      </ActionButton>
                      <FormDialog trigger={<Pencil className="size-4" />} triggerClass="btn-ghost px-2 py-1" title={`Edit ${c.code}`} action={saveCouponAction.bind(null, c.id)}>
                        <CouponFields c={{ ...c, startsAt: ymd(c.startsAt), endsAt: ymd(c.endsAt) }} />
                      </FormDialog>
                      <ActionButton className="btn-ghost px-2 py-1 text-red-700" title="Delete" action={deleteCouponAction.bind(null, c.id)} confirm={{ title: `Delete ${c.code}?`, body: "Coupons that were used are turned off instead.", danger: true, confirmLabel: "Delete" }}>
                        <Trash className="size-4" />
                      </ActionButton>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
