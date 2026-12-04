import type { Metadata } from "next";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash } from "lucide-react";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { PageHeader, Pill } from "@/components/admin/ui";
import { ActionButton, Check, Field, FormDialog } from "@/components/admin/forms";
import { deleteSectionAction, moveSectionAction, saveSectionAction } from "../content-actions";

export const metadata: Metadata = { title: "Home sections" };

const TYPES: Record<string, string> = {
  CATEGORY: "Products from a category",
  BEST_SELLING: "Best sellers",
  NEW: "New arrivals",
  COMBOS: "Combo packs",
  OFFERS: "Products on offer",
  FEATURED: "Featured products",
};

type S = { id: number; title: string; type: string; categoryId: number | null; limit: number; sortOrder: number; isActive: boolean };

function Fields({ s, cats }: { s?: S; cats: { id: number; name: string; nameEn: string | null }[] }) {
  return (
    <>
      <Field label="Heading (Bangla)" name="title" defaultValue={s?.title} required lang="bn" />
      <label className="block">
        <span className="label">Shows</span>
        <select name="type" defaultValue={s?.type ?? "CATEGORY"} className="field text-sm">
          {Object.entries(TYPES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="label">Category (for “products from a category”)</span>
        <select name="categoryId" defaultValue={s?.categoryId ?? ""} className="field text-sm">
          <option value="">—</option>
          {cats.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nameEn ? `${c.nameEn} · ${c.name}` : c.name}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <Field label="How many products" name="limit" type="number" min={4} max={24} defaultValue={s?.limit ?? 10} />
        <Field label="Order" name="sortOrder" type="number" defaultValue={s?.sortOrder ?? 100} />
      </div>
      <Check name="isActive" label="Show on the home page" defaultChecked={s?.isActive ?? true} />
    </>
  );
}

export default async function HomeSectionsPage() {
  await requireStaff(["OWNER", "MANAGER"]);
  const [sections, cats] = await Promise.all([
    db.homeSection.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }], include: { category: { select: { name: true } } } }),
    db.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, nameEn: true } }),
  ]);
  return (
    <>
      <PageHeader
        title="Home sections"
        subtitle="The product rows on the home page, top to bottom. Empty rows are skipped automatically."
        actions={
          <FormDialog trigger={<><Plus className="size-4" /> Add section</>} triggerClass="btn-green text-sm" title="Add section" action={saveSectionAction.bind(null, null)} submitLabel="Add">
            <Fields cats={cats} />
          </FormDialog>
        }
      />
      <ol className="divide-y divide-line rounded-xl border border-line bg-white">
        {sections.map((s, i) => (
          <li key={s.id} className={`flex items-center gap-3 px-4 py-3 text-sm ${s.isActive ? "" : "bg-stone-50 text-muted"}`}>
            <span className="w-6 text-center text-xs text-muted tabular-nums">{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{s.title}</span>
              <span className="text-xs text-muted">
                {TYPES[s.type] ?? s.type}
                {s.category ? `: ${s.category.name}` : ""} · up to {s.limit}
              </span>
            </span>
            {!s.isActive && <Pill>Hidden</Pill>}
            <ActionButton className="btn-ghost px-1.5 py-1" action={moveSectionAction.bind(null, s.id, -1)} disabled={i === 0} title="Move up">
              <ArrowUp className="size-4" />
            </ActionButton>
            <ActionButton className="btn-ghost px-1.5 py-1" action={moveSectionAction.bind(null, s.id, 1)} disabled={i === sections.length - 1} title="Move down">
              <ArrowDown className="size-4" />
            </ActionButton>
            <FormDialog trigger={<Pencil className="size-4" />} triggerClass="btn-ghost px-1.5 py-1" title="Edit section" action={saveSectionAction.bind(null, s.id)}>
              <Fields s={s} cats={cats} />
            </FormDialog>
            <ActionButton className="btn-ghost px-1.5 py-1 text-red-700" title="Remove" action={deleteSectionAction.bind(null, s.id)} confirm={{ title: `Remove “${s.title}”?`, danger: true, confirmLabel: "Remove" }}>
              <Trash className="size-4" />
            </ActionButton>
          </li>
        ))}
        {!sections.length && <li className="px-4 py-6 text-sm text-muted">No sections. The home page will show only banners and categories.</li>}
      </ol>
    </>
  );
}
