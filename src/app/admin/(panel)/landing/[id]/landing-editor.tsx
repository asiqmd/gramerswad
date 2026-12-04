"use client";

import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, CircleCheck, CircleAlert, ImagePlus, LoaderCircle, Plus, Trash, X } from "lucide-react";
import { Markdown } from "@/components/markdown";
import { ActionButton, ActionForm, Check, Field, FieldError, Submit } from "@/components/admin/forms";
import { ImageField } from "@/components/admin/image-field";
import { uploadImage } from "@/components/admin/upload";
import { toast } from "@/components/admin/toast";
import { parseVideo } from "@/lib/landing-shared";
import { deleteLandingAction, saveLandingAction } from "../actions";

export type LandingForm = {
  id: number;
  slug: string;
  productId: number;
  title: string;
  subtitle: string;
  badge: string;
  heroImage: string | null;
  videoUrl: string;
  ctaText: string;
  benefits: string;
  body: string;
  gallery: string[];
  faqs: { q: string; a: string }[];
  showReviews: boolean;
  offerEndsAt: string;
  isActive: boolean;
  showOnHome: boolean;
  sortOrder: number;
  seoTitle: string;
  seoDescription: string;
};

type ProductOption = { id: number; name: string; nameEn: string | null; slug: string; isActive: boolean };

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border border-line bg-white p-4">
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        {hint && <p className="text-xs text-muted">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

export function LandingEditor({ page, products }: { page: LandingForm | null; products: ProductOption[] }) {
  const [slug, setSlug] = useState(page?.slug ?? "");
  const [video, setVideo] = useState(page?.videoUrl ?? "");
  const [body, setBody] = useState(page?.body ?? "");
  const [gallery, setGallery] = useState<string[]>(page?.gallery ?? []);
  const [faqs, setFaqs] = useState<{ key: number; q: string; a: string }[]>(() => (page?.faqs ?? []).map((f, i) => ({ key: i, ...f })));
  const [uploading, setUploading] = useState(0);
  const nextKey = useRef(1000);
  const fileInput = useRef<HTMLInputElement>(null);
  const parsedVideo = parseVideo(video);

  async function addImages(files: FileList | null) {
    const list = Array.from(files ?? []).slice(0, 12 - gallery.length);
    if (!list.length) return;
    setUploading((n) => n + list.length);
    for (const f of list) {
      try {
        const url = await uploadImage(f, "landing", slug || undefined);
        setGallery((g) => [...g, url]);
      } catch (e) {
        toast(false, (e as Error).message);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  }

  const move = (i: number, d: -1 | 1) =>
    setGallery((g) => {
      const j = i + d;
      if (j < 0 || j >= g.length) return g;
      const c = [...g];
      [c[i], c[j]] = [c[j], c[i]];
      return c;
    });

  return (
    <ActionForm
      action={saveLandingAction.bind(null, page?.id ?? null)}
      redirectTo={(r) => (!page && r.data ? `/admin/landing/${(r.data as { id: number }).id}` : null)}
      className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]"
    >
      <div className="min-w-0 space-y-4">
        <Section title="Product and headline" hint="The headline is the first thing people read. Say what they get and why it's worth it.">
          <label className="block">
            <span className="label">Product</span>
            <select
              name="productId"
              defaultValue={page?.productId ?? ""}
              required
              className="field text-sm"
              onChange={(e) => {
                const p = products.find((x) => x.id === Number(e.target.value));
                if (p && !slug) setSlug(p.slug);
              }}
            >
              <option value="">Choose the product…</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.nameEn ? ` — ${p.nameEn}` : ""}
                  {p.isActive ? "" : " (hidden)"}
                </option>
              ))}
            </select>
            <FieldError name="productId" />
            <span className="mt-1 block text-xs text-muted">Price, sizes and stock come from the product, so they&apos;re always current.</span>
          </label>
          <Field label="Headline (Bangla)" name="title" defaultValue={page?.title} required lang="bn" placeholder="সুন্দরবনের খাঁটি চাকের মধু — সরাসরি মৌয়ালের কাছ থেকে" />
          <Field label="Sub-headline" name="subtitle" defaultValue={page?.subtitle} lang="bn" placeholder="কোনো চিনি বা সিরাপ মেশানো নয়। পছন্দ না হলে ডেলিভারির সময়ই ফেরত দিন।" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Badge (optional)" name="badge" defaultValue={page?.badge} lang="bn" placeholder="শীতের অফার" hint="Short tag above the headline." />
            <Field label="Button text" name="ctaText" defaultValue={page?.ctaText ?? "এখনই অর্ডার করুন"} lang="bn" maxLength={40} />
          </div>
        </Section>

        <Section title="Photo and video" hint="Use your best real photo. If there's no photo here, the product's first photo is used.">
          <ImageField name="heroImage" folder="landing" defaultValue={page?.heroImage} label="Main photo" aspect="aspect-square" hint="Square works best on phones, about 1200 × 1200 px." />
          <label className="block">
            <span className="label">Video link (optional)</span>
            <input name="videoUrl" value={video} onChange={(e) => setVideo(e.target.value)} placeholder="https://youtu.be/…  or a Facebook video link" className="field text-sm" inputMode="url" />
            <FieldError name="videoUrl" />
            {video.trim() && (
              <span className={`mt-1 flex items-center gap-1 text-xs ${parsedVideo ? "text-green" : "text-red-600"}`}>
                {parsedVideo ? <CircleCheck className="size-3.5" /> : <CircleAlert className="size-3.5" />}
                {parsedVideo ? (parsedVideo.kind === "youtube" ? "YouTube video" : parsedVideo.kind === "facebook" ? "Facebook video" : "Video file") : "Use a YouTube or Facebook link, or an https .mp4 link"}
              </span>
            )}
          </label>
        </Section>

        <Section title="Why buy it" hint="One benefit per line. Keep each short and true; they show with check marks.">
          <textarea
            name="benefits"
            defaultValue={page?.benefits}
            rows={6}
            lang="bn"
            className="field text-sm leading-6"
            placeholder={"১০০% খাঁটি, ল্যাবে পরীক্ষিত\nসরাসরি মৌয়ালের কাছ থেকে সংগ্রহ\nফুড-গ্রেড বোতলে, লিক-প্রুফ প্যাকিং\nপণ্য হাতে পেয়ে টাকা দিন"}
          />
        </Section>

        <Section title="Story / details (optional)" hint="## Heading · **bold** · - list. Shown below the benefits.">
          <div className="grid gap-3 lg:grid-cols-2">
            <textarea name="body" value={body} onChange={(e) => setBody(e.target.value)} rows={10} lang="bn" className="field font-mono text-sm leading-6" />
            <div className="max-h-72 overflow-y-auto rounded-lg border border-line bg-paper p-3" aria-label="Preview">
              {body.trim() ? <Markdown source={body} /> : <p className="text-sm text-muted">Preview appears here.</p>}
            </div>
          </div>
        </Section>

        <Section title="More photos (optional)" hint="Packing, the farm, the product up close. Up to 12.">
          {gallery.map((u) => (
            <input key={u} type="hidden" name="gallery" value={u} />
          ))}
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {gallery.map((u, i) => (
              <div key={u} className="group relative aspect-square overflow-hidden rounded-lg border border-line bg-cream">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={u} alt="" className="size-full object-cover" />
                <div className="absolute inset-x-1 bottom-1 flex justify-between">
                  <span className="flex gap-0.5">
                    <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="rounded bg-white/90 p-1 shadow disabled:opacity-40" aria-label="Move left">
                      <ArrowUp className="size-3 -rotate-90" />
                    </button>
                    <button type="button" onClick={() => move(i, 1)} disabled={i === gallery.length - 1} className="rounded bg-white/90 p-1 shadow disabled:opacity-40" aria-label="Move right">
                      <ArrowDown className="size-3 -rotate-90" />
                    </button>
                  </span>
                  <button type="button" onClick={() => setGallery((g) => g.filter((x) => x !== u))} className="rounded bg-white/90 p-1 text-red-700 shadow" aria-label="Remove photo">
                    <X className="size-3" />
                  </button>
                </div>
              </div>
            ))}
            {gallery.length < 12 && (
              <button type="button" onClick={() => fileInput.current?.click()} className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-line bg-stone-50 text-xs text-muted hover:text-green">
                {uploading ? <LoaderCircle className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
                {uploading ? "Uploading…" : "Add photos"}
              </button>
            )}
          </div>
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              void addImages(e.target.files);
              e.target.value = "";
            }}
          />
        </Section>

        <Section title="Questions customers ask (optional)" hint="Answer the doubts that stop people ordering: is it pure, how long does delivery take, can I return it.">
          <div className="space-y-3">
            {faqs.map((f, i) => (
              <div key={f.key} className="space-y-2 rounded-lg border border-line p-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-muted">Q{i + 1}</span>
                  <input name="faqQ" defaultValue={f.q} lang="bn" placeholder="প্রশ্ন" className="field flex-1 text-sm" />
                  <button type="button" onClick={() => setFaqs((x) => x.filter((y) => y.key !== f.key))} className="rounded p-1.5 text-red-700 hover:bg-red-50" aria-label={`Remove question ${i + 1}`}>
                    <Trash className="size-4" />
                  </button>
                </div>
                <textarea name="faqA" defaultValue={f.a} lang="bn" rows={2} placeholder="উত্তর" className="field text-sm" />
              </div>
            ))}
            <button type="button" onClick={() => setFaqs((x) => [...x, { key: nextKey.current++, q: "", a: "" }])} className="btn-outline text-sm">
              <Plus className="size-4" /> Add question
            </button>
          </div>
        </Section>

        <Section title="Search and sharing (optional)" hint="Shown in Google results and when the link is shared on Facebook. Leave empty to use the headline.">
          <Field label="SEO title" name="seoTitle" defaultValue={page?.seoTitle} lang="bn" maxLength={70} />
          <Field label="SEO description" name="seoDescription" defaultValue={page?.seoDescription} lang="bn" maxLength={170} />
        </Section>
      </div>

      <aside className="space-y-3 rounded-xl border border-line bg-white p-4 lg:sticky lg:top-6 lg:self-start">
        <label className="block">
          <span className="label">URL</span>
          <span className="flex items-center">
            <span className="rounded-l-lg border border-r-0 border-line bg-stone-50 px-2 py-2 font-mono text-xs text-muted">/landing/</span>
            <input name="slug" value={slug} onChange={(e) => setSlug(e.target.value)} required placeholder="sundarban-honey" className="field rounded-l-none font-mono text-sm" />
          </span>
          <FieldError name="slug" />
          <span className="mt-1 block text-xs text-muted">English letters and dashes. Changing it breaks links already shared.</span>
        </label>
        <Field
          label="Offer ends (optional)"
          name="offerEndsAt"
          type="datetime-local"
          defaultValue={page?.offerEndsAt}
          hint="Bangladesh time. Shows a real countdown until then; hidden after it ends."
        />
        <Field label="Order on home page" name="sortOrder" type="number" defaultValue={page?.sortOrder ?? 0} />
        <Check name="isActive" label="Page is live" defaultChecked={page?.isActive ?? true} />
        <Check name="showOnHome" label="Show on the home page" defaultChecked={page?.showOnHome ?? true} />
        <Check name="showReviews" label="Show customer reviews" defaultChecked={page?.showReviews ?? true} hint="Approved reviews of this product." />
        <Submit className="btn-green w-full text-sm">{page ? "Save landing page" : "Create landing page"}</Submit>
        {page && (
          <>
            <a href={`/landing/${page.slug}`} target="_blank" rel="noreferrer" className="btn-outline w-full text-sm">
              Open the page
            </a>
            <ActionButton
              className="btn-ghost w-full text-sm text-red-700 hover:bg-red-50"
              action={deleteLandingAction.bind(null, page.id)}
              redirectTo="/admin/landing"
              confirm={{ title: `Delete “${page.title}”?`, body: "The link will show “not found”. Orders placed from it are kept.", danger: true, confirmLabel: "Delete" }}
            >
              <Trash className="size-4" /> Delete page
            </ActionButton>
          </>
        )}
      </aside>
    </ActionForm>
  );
}
