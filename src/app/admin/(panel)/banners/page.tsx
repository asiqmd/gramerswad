import type { Metadata } from "next";
import { Plus, Pencil, Trash, Image as ImageIcon } from "lucide-react";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { PageHeader, Pill } from "@/components/admin/ui";
import { ActionButton, Check, Field, FormDialog } from "@/components/admin/forms";
import { ImageField } from "@/components/admin/image-field";
import { deleteBannerAction, saveBannerAction, toggleBannerAction } from "../content-actions";

export const metadata: Metadata = { title: "Banners" };

const POS: Record<string, { label: string; hint: string; aspect: string }> = {
  HERO_MAIN: { label: "Main slider", hint: "Wide image, about 1600 × 640 px. Several rotate.", aspect: "aspect-[5/2]" },
  HERO_SIDE: { label: "Beside the slider", hint: "About 800 × 640 px. The first two show.", aspect: "aspect-[5/4]" },
  STRIP: { label: "Strip between sections", hint: "Very wide, about 1600 × 300 px.", aspect: "aspect-[16/3]" },
};

type B = { id: number; title: string; subtitle: string | null; image: string; link: string | null; position: string; sortOrder: number; isActive: boolean };

function BannerFields({ b }: { b?: B }) {
  return (
    <>
      <ImageField name="image" folder="banners" defaultValue={b?.image} label="Image" aspect="aspect-[5/2]" hint="Put text in the image itself only if it's large and readable on phones." />
      <Field label="Title (Bangla, also the image description)" name="title" defaultValue={b?.title} required lang="bn" />
      <Field label="Subtitle" name="subtitle" defaultValue={b?.subtitle ?? ""} lang="bn" />
      <Field label="Link" name="link" defaultValue={b?.link ?? ""} placeholder="/collections/modhu or /offers" />
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="label">Where</span>
          <select name="position" defaultValue={b?.position ?? "HERO_MAIN"} className="field text-sm">
            {Object.entries(POS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
        <Field label="Order" name="sortOrder" type="number" defaultValue={b?.sortOrder ?? 0} />
      </div>
      <Check name="isActive" label="Show on the site" defaultChecked={b?.isActive ?? true} />
    </>
  );
}

export default async function BannersPage() {
  await requireStaff(["OWNER", "MANAGER"]);
  const banners = await db.banner.findMany({ orderBy: [{ position: "asc" }, { sortOrder: "asc" }] });
  return (
    <>
      <PageHeader
        title="Banners"
        subtitle="Home page slider and promo images."
        actions={
          <FormDialog trigger={<><Plus className="size-4" /> Add banner</>} triggerClass="btn-green text-sm" title="Add banner" action={saveBannerAction.bind(null, null)} submitLabel="Add" wide>
            <BannerFields />
          </FormDialog>
        }
      />
      <div className="space-y-6">
        {Object.entries(POS).map(([pos, meta]) => {
          const list = banners.filter((b) => b.position === pos);
          return (
            <section key={pos}>
              <h2 className="mb-1 text-sm font-semibold">{meta.label}</h2>
              <p className="mb-2 text-xs text-muted">{meta.hint}</p>
              {list.length === 0 ? (
                <p className="flex items-center gap-2 rounded-xl border border-dashed border-line bg-white px-4 py-6 text-sm text-muted">
                  <ImageIcon className="size-5 text-kraft" /> None.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {list.map((b) => (
                    <article key={b.id} className={`overflow-hidden rounded-xl border border-line bg-white ${b.isActive ? "" : "opacity-60"}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={b.image} alt={b.title} className={`w-full bg-cream object-cover ${meta.aspect}`} />
                      <div className="flex items-start gap-2 p-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{b.title}</p>
                          <p className="truncate text-xs text-muted">
                            #{b.sortOrder} · {b.link ?? "no link"}
                          </p>
                        </div>
                        {!b.isActive && <Pill>Hidden</Pill>}
                        <ActionButton className="btn-ghost px-2 py-1 text-xs" action={toggleBannerAction.bind(null, b.id)}>
                          {b.isActive ? "Hide" : "Show"}
                        </ActionButton>
                        <FormDialog trigger={<Pencil className="size-4" />} triggerClass="btn-ghost px-2 py-1" title="Edit banner" action={saveBannerAction.bind(null, b.id)} wide>
                          <BannerFields b={b} />
                        </FormDialog>
                        <ActionButton className="btn-ghost px-2 py-1 text-red-700" title="Delete" action={deleteBannerAction.bind(null, b.id)} confirm={{ title: "Delete this banner?", danger: true, confirmLabel: "Delete" }}>
                          <Trash className="size-4" />
                        </ActionButton>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
