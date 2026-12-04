import type { Metadata } from "next";
import { Pencil, Plus } from "lucide-react";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { takaEn } from "@/lib/money";
import { getSettings } from "@/lib/settings";
import { PageHeader, Panel } from "@/components/admin/ui";
import { Field, FormDialog } from "@/components/admin/forms";
import { addThanaAction, saveZoneAction, setDistrictZoneAction, setThanaZoneAction } from "./actions";
import { ZoneSelect } from "./zone-select";

export const metadata: Metadata = { title: "Delivery zones" };

export default async function DeliveryPage() {
  await requireStaff(["OWNER", "MANAGER"]);
  const [zones, districts, settings] = await Promise.all([
    db.deliveryZone.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { districts: true, thanas: true } } } }),
    db.district.findMany({ orderBy: { name: "asc" }, include: { thanas: { orderBy: { name: "asc" } } } }),
    getSettings(),
  ]);
  const zoneOpts = zones.map((z) => ({ id: z.id, name: z.name }));
  const withThanas = districts.filter((d) => d.thanas.length);

  return (
    <>
      <PageHeader title="Delivery zones" subtitle="Each district belongs to a zone; a thana can override its district (e.g. Savar is in Dhaka district but charged as a suburb)." />
      <div className="mb-4 grid gap-3 md:grid-cols-3">
        {zones.map((z) => (
          <article key={z.id} className="rounded-xl border border-line bg-white p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-semibold">{z.name}</h2>
                <p className="font-mono text-[11px] text-muted">{z.code}</p>
              </div>
              <FormDialog trigger={<Pencil className="size-4" />} triggerClass="btn-ghost px-2 py-1" title={`Edit ${z.name}`} action={saveZoneAction.bind(null, z.id)}>
                <Field label="Name (Bangla, shown at checkout)" name="name" defaultValue={z.name} required lang="bn" />
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Fee (৳)" name="baseFee" inputMode="decimal" defaultValue={z.baseFee / 100} required />
                  <Field label="Includes up to (kg)" name="baseWeightKg" type="number" min={1} defaultValue={z.baseWeightGrams / 1000} />
                </div>
                <Field label="Each extra kg (৳)" name="extraPerKg" inputMode="decimal" defaultValue={z.extraPerKg / 100} hint="Charged per started kg above the included weight." />
                <Field label="Delivery time shown to customers" name="etaText" defaultValue={z.etaText} required lang="bn" />
              </FormDialog>
            </div>
            <p className="mt-3 text-2xl font-semibold tabular-nums">{takaEn(z.baseFee)}</p>
            <p className="text-sm text-muted">
              up to {z.baseWeightGrams / 1000} kg{z.extraPerKg ? ` · +${takaEn(z.extraPerKg)} per extra kg` : ""}
            </p>
            <p className="mt-2 text-xs text-muted">
              {z.etaText} · {z._count.districts} districts{z._count.thanas ? ` · ${z._count.thanas} thana overrides` : ""}
            </p>
          </article>
        ))}
      </div>
      <p className="mb-4 rounded-lg bg-stone-100 px-4 py-2.5 text-sm text-muted">
        Free delivery {settings.freeDeliveryThreshold ? `on orders of ${takaEn(settings.freeDeliveryThreshold)} or more` : "threshold is off"} (change in Settings). Products marked “free delivery” also ship free.
      </p>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title={`Districts (${districts.length})`} bodyClass="max-h-[640px] overflow-y-auto">
          <ul className="divide-y divide-line text-sm">
            {districts.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-2 px-4 py-1.5">
                <span>
                  {d.name} <span className="text-muted">· {d.bnName}</span>
                </span>
                <ZoneSelect label={`Zone for ${d.name}`} value={d.zoneId} zones={zoneOpts} action={setDistrictZoneAction.bind(null, d.id)} />
              </li>
            ))}
          </ul>
        </Panel>
        <div className="space-y-4">
          {withThanas.map((d) => (
            <Panel
              key={d.id}
              title={`${d.name} thanas (${d.thanas.length})`}
              actions={
                <FormDialog trigger={<><Plus className="size-3.5" /> Add</>} triggerClass="btn-ghost px-2 py-1 text-xs" title={`Add a thana in ${d.name}`} action={addThanaAction.bind(null, d.id)} submitLabel="Add">
                  <Field label="English name" name="name" required />
                  <Field label="Bangla name" name="bnName" required lang="bn" />
                </FormDialog>
              }
              bodyClass="max-h-[640px] overflow-y-auto"
            >
              <ul className="divide-y divide-line text-sm">
                {d.thanas.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-2 px-4 py-1.5">
                    <span>
                      {t.name} <span className="text-muted">· {t.bnName}</span>
                    </span>
                    <ZoneSelect label={`Zone for ${t.name}`} value={t.zoneId} zones={zoneOpts} allowInherit action={setThanaZoneAction.bind(null, t.id)} />
                  </li>
                ))}
              </ul>
            </Panel>
          ))}
          <p className="text-xs text-muted">Other districts have no thana list at checkout; customers type the area in the address.</p>
        </div>
      </div>
    </>
  );
}
