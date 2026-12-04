"use client";

import { useState } from "react";
import { Trash } from "lucide-react";
import { Markdown } from "@/components/markdown";
import { ActionButton, ActionForm, Check, Field, Submit } from "@/components/admin/forms";
import { deletePageAction, savePageAction } from "../../content-actions";

type P = { id: number; title: string; slug: string; content: string; isPublished: boolean; showInFooter: boolean; sortOrder: number };

export function PageEditor({ page }: { page: P | null }) {
  const [content, setContent] = useState(page?.content ?? "");
  const [tab, setTab] = useState<"write" | "preview">("write");
  return (
    <ActionForm action={savePageAction.bind(null, page?.id ?? null)} redirectTo={(r) => (!page && r.data ? `/admin/pages/${(r.data as { id: number }).id}` : null)} className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0 space-y-3 rounded-xl border border-line bg-white p-4">
        <Field label="Title (Bangla)" name="title" defaultValue={page?.title} required lang="bn" />
        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="label mb-0">Content</span>
            <div className="flex rounded-lg bg-stone-100 p-0.5 text-xs lg:hidden" role="tablist">
              {(["write", "preview"] as const).map((t) => (
                <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded-md px-2.5 py-1 capitalize ${tab === t ? "bg-white shadow-sm" : ""}`}>
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <textarea name="content" value={content} onChange={(e) => setContent(e.target.value)} lang="bn" rows={24} className={`field font-mono text-sm leading-6 ${tab === "preview" ? "hidden lg:block" : ""}`} />
            <div className={`max-h-[38rem] overflow-y-auto rounded-lg border border-line bg-paper p-4 ${tab === "write" ? "hidden lg:block" : ""}`} aria-label="Preview">
              {content.trim() ? <Markdown source={content} /> : <p className="text-sm text-muted">Preview appears here.</p>}
            </div>
          </div>
          <p className="mt-1 text-xs text-muted">## Heading · ### Sub-heading · **bold** · *italic* · - list · 1. numbered · [link text](/pages/faq)</p>
        </div>
      </div>
      <aside className="space-y-3 rounded-xl border border-line bg-white p-4 lg:sticky lg:top-6 lg:self-start">
        <Field label="URL slug" name="slug" defaultValue={page?.slug} required placeholder="refund-policy" className="[&_input]:font-mono" />
        <Field label="Footer order" name="sortOrder" type="number" defaultValue={page?.sortOrder ?? 0} />
        <Check name="isPublished" label="Published" defaultChecked={page?.isPublished ?? true} />
        <Check name="showInFooter" label="Link in the footer" defaultChecked={page?.showInFooter ?? true} />
        <Submit className="btn-green w-full text-sm">{page ? "Save page" : "Create page"}</Submit>
        {page && (
          <ActionButton className="btn-ghost w-full text-sm text-red-700 hover:bg-red-50" action={deletePageAction.bind(null, page.id)} redirectTo="/admin/pages" confirm={{ title: `Delete “${page.title}”?`, body: "Links to this page will show “not found”.", danger: true, confirmLabel: "Delete" }}>
            <Trash className="size-4" /> Delete page
          </ActionButton>
        )}
      </aside>
    </ActionForm>
  );
}
