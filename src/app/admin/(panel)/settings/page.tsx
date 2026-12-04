import type { Metadata } from "next";
import { CircleCheck, CircleDashed, Trash } from "lucide-react";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { PageHeader, Panel, fmtDate } from "@/components/admin/ui";
import { ActionButton, ActionForm, Check, Field, Submit } from "@/components/admin/forms";
import { addBlockAction, courierBalanceAction, removeBlockAction, saveCheckoutAction, saveStoreAction } from "./actions";

export const metadata: Metadata = { title: "Settings" };

const tk = (p: number) => (p ? String(p / 100) : "");

function Status({ ok, label, detail }: { ok: boolean; label: string; detail: string }) {
  return (
    <li className="flex items-start gap-2.5 py-2 text-sm">
      {ok ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" /> : <CircleDashed className="mt-0.5 size-4 shrink-0 text-muted" />}
      <span>
        <span className="font-medium">{label}</span>
        <span className="block text-xs text-muted">{detail}</span>
      </span>
    </li>
  );
}

export default async function SettingsPage() {
  await requireStaff(["OWNER"]);
  const [s, blocks] = await Promise.all([getSettings(), db.blockEntry.findMany({ orderBy: { createdAt: "desc" }, take: 200 })]);
  const env = process.env;
  const courierLive = env.COURIER_PROVIDER === "steadfast" && !!env.STEADFAST_API_KEY && !!env.STEADFAST_SECRET_KEY;
  const smsLive = !!env.SMS_PROVIDER && env.SMS_PROVIDER !== "log" && !!env.SMS_API_KEY;

  return (
    <>
      <PageHeader title="Settings" subtitle="Only the owner can change these." />
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Store details">
          <ActionForm action={saveStoreAction} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Store name" name="storeName" defaultValue={s.storeName} lang="bn" />
              <Field label="Company (legal name)" name="companyName" defaultValue={s.companyName} placeholder="Gramer Swad Agro" hint="Copyright line, invoices and the contact page." />
              <Field label="Tagline" name="tagline" defaultValue={s.tagline} lang="bn" />
              <Field label="Hotline (shown on the site)" name="hotline" defaultValue={s.hotline} placeholder="09XXXXXXXXX" />
              <Field label="WhatsApp number" name="whatsapp" defaultValue={s.whatsapp ? s.whatsapp.replace(/^88/, "") : ""} placeholder="01XXXXXXXXX" hint="Shows a WhatsApp order button on products." />
              <Field label="Email" name="email" type="email" defaultValue={s.email} />
              <Field label="Facebook page" name="facebookUrl" defaultValue={s.facebookUrl} placeholder="https://facebook.com/…" />
              <Field label="Messenger link" name="messengerUrl" defaultValue={s.messengerUrl} placeholder="https://m.me/…" />
            </div>
            <label className="block">
              <span className="label">Business address</span>
              <textarea name="address" defaultValue={s.address} rows={2} lang="bn" className="field text-sm" />
            </label>
            <fieldset className="rounded-lg border border-line p-3">
              <legend className="px-1 text-xs font-medium text-muted">Legal (shown in the footer and on invoices; required for e-commerce in Bangladesh)</legend>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Trade licence no." name="tradeLicense" defaultValue={s.tradeLicense} />
                <Field label="TIN / VAT (BIN)" name="tin" defaultValue={s.tin} />
                <Field label="DBID" name="dbid" defaultValue={s.dbid} />
              </div>
            </fieldset>
            <Field label="Announcement bar (top of the shop)" name="announcement" defaultValue={s.announcement} lang="bn" maxLength={160} hint="Leave empty to hide it." />
            <Submit className="btn-green text-sm">Save store details</Submit>
          </ActionForm>
        </Panel>

        <div className="space-y-4">
          <Panel title="Checkout & fraud protection">
            <ActionForm action={saveCheckoutAction} className="space-y-4">
              <fieldset>
                <legend className="label">Phone verification (SMS code) at checkout</legend>
                <div className="space-y-2">
                  {[
                    ["off", "Off", "Fastest checkout, more fake orders."],
                    ["new", "New numbers only (recommended)", "First order from a number needs the code; returning customers skip it."],
                    ["all", "Every order", "Strongest protection; costs one SMS per order."],
                  ].map(([v, l, h]) => (
                    <label key={v} className="flex items-start gap-2.5 text-sm">
                      <input type="radio" name="otpMode" value={v} defaultChecked={s.otpMode === v} className="mt-0.5 size-4 accent-green" />
                      <span>
                        {l}
                        <span className="block text-xs text-muted">{h}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Free delivery from (৳)" name="freeDeliveryThreshold" inputMode="decimal" defaultValue={tk(s.freeDeliveryThreshold)} placeholder="Off" hint="Empty = no free-delivery threshold" />
                <Field label="Minimum order (৳)" name="minOrderAmount" inputMode="decimal" defaultValue={tk(s.minOrderAmount)} placeholder="None" />
                <Field label="Max orders per phone in 24 h" name="maxOrdersPerPhone24h" type="number" min={0} max={50} defaultValue={s.maxOrdersPerPhone24h} hint="0 = no limit. Staff orders skip this." />
                <Field label="Flag orders above (৳)" name="highValueThreshold" inputMode="decimal" defaultValue={tk(s.highValueThreshold)} hint="Marked “High value” for a confirm call" />
              </div>
              <fieldset>
                <legend className="label">SMS to customers</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Check name="sms_orderPlaced" label="Order received" defaultChecked={s.sms.orderPlaced} />
                  <Check name="sms_orderConfirmed" label="Order confirmed" defaultChecked={s.sms.orderConfirmed} />
                  <Check name="sms_orderShipped" label="Handed to courier (with tracking)" defaultChecked={s.sms.orderShipped} />
                  <Check name="sms_orderDelivered" label="Delivered" defaultChecked={s.sms.orderDelivered} />
                </div>
                <p className="mt-1 text-xs text-muted">Bangla SMS is 70 characters per part, about ৳0.35 each.</p>
              </fieldset>
              <Submit className="btn-green text-sm">Save checkout settings</Submit>
            </ActionForm>
          </Panel>

          <Panel
            title="Integrations"
            actions={
              courierLive && (
                <ActionButton className="btn-ghost px-2 py-1 text-xs" action={courierBalanceAction}>
                  Check courier balance
                </ActionButton>
              )
            }
          >
            <ul className="divide-y divide-line">
              <Status ok={courierLive} label="Steadfast courier" detail={courierLive ? "Live: bookings go to Steadfast." : "Test mode: bookings are simulated. Set COURIER_PROVIDER=steadfast and the API keys in .env."} />
              <Status ok={!!env.STEADFAST_WEBHOOK_TOKEN} label="Courier status webhook" detail={`In Steadfast, set the webhook to ${env.SITE_URL ?? "https://your-site"}/api/courier/steadfast with the STEADFAST_WEBHOOK_TOKEN as Bearer token.`} />
              <Status ok={smsLive} label="SMS gateway" detail={smsLive ? `Sending through ${env.SMS_PROVIDER}.` : "Test mode: SMS are only logged. Set SMS_PROVIDER, SMS_API_KEY and SMS_SENDER_ID in .env."} />
              <Status ok={!!env.FB_PIXEL_ID} label="Facebook Pixel" detail={env.FB_PIXEL_ID ? `Pixel ${env.FB_PIXEL_ID}` : "Set FB_PIXEL_ID."} />
              <Status ok={!!env.FB_CAPI_TOKEN} label="Facebook Conversions API" detail={env.FB_CAPI_TOKEN ? "Purchases are also sent server-side." : "Set FB_CAPI_TOKEN for reliable purchase tracking."} />
              <Status ok={!!env.GA4_ID} label="Google Analytics 4" detail={env.GA4_ID ? `Stream ${env.GA4_ID}` : "Set GA4_ID."} />
            </ul>
            <p className="mt-2 text-xs text-muted">API keys live in the server&apos;s .env file, never in the database. Restart the app after changing them.</p>
          </Panel>
        </div>

        <Panel title="Blocked phones & IPs" className="xl:col-span-2">
          <ActionForm action={addBlockAction} resetOnSuccess className="mb-4 flex flex-wrap items-end gap-2">
            <label className="block">
              <span className="label">Type</span>
              <select name="type" className="field w-auto py-2 text-sm">
                <option value="PHONE">Phone</option>
                <option value="IP">IP address</option>
              </select>
            </label>
            <Field label="Number or IP" name="value" required className="min-w-48 flex-1" />
            <Field label="Reason" name="reason" className="min-w-48 flex-1" />
            <Submit className="btn-outline py-2.5 text-sm">Block</Submit>
          </ActionForm>
          {blocks.length ? (
            <ul className="divide-y divide-line text-sm">
              {blocks.map((b) => (
                <li key={b.id} className="flex items-center gap-3 py-2">
                  <span className="w-14 text-xs text-muted">{b.type === "PHONE" ? "Phone" : "IP"}</span>
                  <span className="font-mono">{b.value}</span>
                  <span className="flex-1 truncate text-muted">{b.reason}</span>
                  <span className="hidden text-xs text-muted sm:inline">{fmtDate(b.createdAt, false)}</span>
                  <ActionButton className="btn-ghost px-2 py-1 text-xs" action={removeBlockAction.bind(null, b.id)} title="Unblock">
                    <Trash className="size-3.5" /> Unblock
                  </ActionButton>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Nobody is blocked.</p>
          )}
        </Panel>
      </div>
    </>
  );
}
