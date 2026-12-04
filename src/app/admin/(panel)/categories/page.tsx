import type { Metadata } from "next";
import { Plus, Pencil, Trash, FolderTree } from "lucide-react";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { PageHeader, Panel, Pill } from "@/components/admin/ui";
import { ActionButton, Check, Field, FormDialog } from "@/components/admin/forms";
import { ImageField } from "@/components/admin/image-field";
import { deleteBrandAction, deleteCategoryAction, saveBrandAction, saveCategoryAction } from "./actions";

export const metadata: Metadata = { title: "Categories" };

type Cat = { id: number; name: string; nameEn: string | null; slug: string; description: string | null; image: string | null; parentId: number | null; sortOrder: number; isActive: boolean; showInNav: boolean; isFeatured: boolean };

function CategoryFields({ c, parents }: { c?: Cat; parents: { id: number; name: string; nameEn: string | null }[] }) {
  return (
    <>
      <Field label="Name in Bangla" name="name" defaultValue={c?.name} required lang="bn" />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="English name" name="nameEn" defaultValue={c?.nameEn ?? ""} />
        <Field label="URL slug" name="slug" defaultValue={c?.slug} placeholder="from English name" className="font-mono" />
      </div>
      <label className="block">
        <span className="label">Parent</span>
        <select name="parentId" defaultValue={c?.parentId ?? ""} className="field text-sm">
          <option value="">None (top level)</option>
          {parents
            .filter((p) => p.id !== c?.id)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.nameEn ? `${p.nameEn} · ${p.name}` : p.name}
              </option>
            ))}
        </select>
      </label>
      <Field label="Short description" name="description" defaultValue={c?.description ?? ""} lang="bn" />
      <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
        <ImageField name="image" folder="categories" defaultValue={c?.image} label="Tile image" hint="Square, shown on the home page" />
        <Field label="Sort order" name="sortOrder" type="number" defaultValue={c?.sortOrder ?? 0} />
      </div>
      <Check name="isActive" label="Visible in the shop" defaultChecked={c?.isActive ?? true} />
      <Check name="showInNav" label="Show in the menu bar" defaultChecked={c?.showInNav ?? true} />
      <Check name="isFeatured" label="Show as a tile on the home page" defaultChecked={c?.isFeatured ?? false} />
    </>
  );
}

export default async function CategoriesPage() {
  await requireStaff(["OWNER", "MANAGER"]);
  const [cats, brands] = await Promise.all([
    db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { _count: { select: { products: true } } } }),
    db.brand.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { products: true } } } }),
  ]);
  const top = cats.filter((c) => !c.parentId);
  const ordered = top.flatMap((t) => [t, ...cats.filter((c) => c.parentId === t.id)]);
  const parents = top.map((t) => ({ id: t.id, name: t.name, nameEn: t.nameEn }));

  return (
    <>
      <PageHeader
        title="Categories"
        subtitle="Two levels: main categories and sub-categories. The menu bar follows the sort order."
        actions={
          <FormDialog trigger={<><Plus className="size-4" /> Add category</>} triggerClass="btn-green text-sm" title="Add category" action={saveCategoryAction.bind(null, null)} submitLabel="Add">
            <CategoryFields parents={parents} />
          </FormDialog>
        }
      />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Panel bodyClass="">
          {ordered.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-14 text-center text-muted">
              <FolderTree className="size-10 text-kraft" />
              No categories yet.
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {ordered.map((c) => (
                <li key={c.id} className={`flex items-center gap-3 px-4 py-2.5 text-sm ${c.parentId ? "pl-12" : ""} ${c.isActive ? "" : "bg-stone-50 text-muted"}`}>
                  <span className="size-10 shrink-0 overflow-hidden rounded-md bg-cream">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {c.image && <img src={c.image} alt="" className="size-full object-cover" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {c.name} {c.nameEn && <span className="font-normal text-muted">· {c.nameEn}</span>}
                    </span>
                    <span className="block font-mono text-xs text-muted">/collections/{c.slug}</span>
                  </span>
                  <span className="hidden flex-wrap justify-end gap-1 sm:flex">
                    {!c.isActive && <Pill>Hidden</Pill>}
                    {c.showInNav && c.isActive && <Pill tone="sky">Menu</Pill>}
                    {c.isFeatured && <Pill tone="green">Home tile</Pill>}
                  </span>
                  <span className="w-20 text-right text-xs text-muted tabular-nums">{c._count.products} products</span>
                  <FormDialog trigger={<Pencil className="size-4" />} triggerClass="btn-ghost px-2 py-1" title={`Edit ${c.name}`} action={saveCategoryAction.bind(null, c.id)}>
                    <CategoryFields c={c} parents={parents} />
                  </FormDialog>
                  <ActionButton className="btn-ghost px-2 py-1 text-red-700" action={deleteCategoryAction.bind(null, c.id)} confirm={{ title: `Delete ${c.name}?`, body: "Only empty categories can be deleted.", danger: true, confirmLabel: "Delete" }} title="Delete">
                    <Trash className="size-4" />
                  </ActionButton>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Brands & sources"
          actions={
            <FormDialog trigger={<><Plus className="size-3.5" /> Add</>} triggerClass="btn-ghost px-2 py-1 text-xs" title="Add brand" action={saveBrandAction.bind(null, null)} submitLabel="Add">
              <Field label="Name" name="name" required />
              <Field label="Slug" name="slug" placeholder="from the name" />
              <ImageField name="logo" folder="brands" label="Logo" />
            </FormDialog>
          }
          bodyClass=""
        >
          <ul className="divide-y divide-line text-sm">
            {brands.map((b) => (
              <li key={b.id} className="flex items-center gap-2 px-4 py-2">
                <span className="flex-1 truncate">{b.name}</span>
                <span className="text-xs text-muted tabular-nums">{b._count.products}</span>
                <FormDialog trigger={<Pencil className="size-3.5" />} triggerClass="btn-ghost px-1.5 py-1" title={`Edit ${b.name}`} action={saveBrandAction.bind(null, b.id)}>
                  <Field label="Name" name="name" defaultValue={b.name} required />
                  <Field label="Slug" name="slug" defaultValue={b.slug} />
                  <ImageField name="logo" folder="brands" label="Logo" defaultValue={b.logo} />
                </FormDialog>
                <ActionButton className="btn-ghost px-1.5 py-1 text-red-700" action={deleteBrandAction.bind(null, b.id)} confirm={{ title: `Delete ${b.name}?`, body: `${b._count.products} product(s) will have no brand.`, danger: true, confirmLabel: "Delete" }} title="Delete">
                  <Trash className="size-3.5" />
                </ActionButton>
              </li>
            ))}
            {!brands.length && <li className="px-4 py-3 text-muted">No brands yet.</li>}
          </ul>
        </Panel>
      </div>
    </>
  );
}
