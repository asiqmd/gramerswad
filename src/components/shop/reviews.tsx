"use client";

import { useActionState, useState } from "react";
import { BadgeCheck, Star } from "lucide-react";
import { submitReview, type ReviewState } from "@/app/(shop)/review-actions";
import { bnDigits } from "@/lib/bn";

export function Stars({ value, size = "size-4" }: { value: number; size?: string }) {
  return (
    <span className="inline-flex" aria-label={`${bnDigits(value.toFixed(1))} / ৫`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`${size} ${i <= Math.round(value) ? "fill-orange text-orange" : "fill-line text-line"}`} aria-hidden />
      ))}
    </span>
  );
}

type Review = { id: number; name: string; rating: number; comment: string; isVerified: boolean; createdAt: string };

export function Reviews({
  productId,
  rating,
  reviews,
}: {
  productId: number;
  rating: { avg: number; count: number; breakdown: { rating: number; count: number }[] };
  reviews: Review[];
}) {
  const [state, action, pending] = useActionState<ReviewState, FormData>(submitReview, null);
  const [score, setScore] = useState(5);
  const [showForm, setShowForm] = useState(false);

  return (
    <section id="reviews" className="scroll-mt-36">
      <h2 className="mb-4 text-xl font-bold">রিভিউ ({bnDigits(rating.count)})</h2>
      <div className="grid gap-6 md:grid-cols-[260px_1fr]">
        <div className="card p-4">
          <p className="text-4xl font-extrabold">{rating.count ? bnDigits(rating.avg.toFixed(1)) : "—"}</p>
          <Stars value={rating.avg} size="size-5" />
          <ul className="mt-3 space-y-1">
            {rating.breakdown.map((b) => (
              <li key={b.rating} className="flex items-center gap-2 text-sm">
                <span className="w-3">{bnDigits(b.rating)}</span>
                <Star className="size-3.5 fill-orange text-orange" aria-hidden />
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-cream">
                  <span className="block h-full rounded-full bg-orange" style={{ width: `${rating.count ? (b.count / rating.count) * 100 : 0}%` }} />
                </span>
                <span className="w-6 text-right text-muted">{bnDigits(b.count)}</span>
              </li>
            ))}
          </ul>
          <button onClick={() => setShowForm((s) => !s)} className="btn-outline mt-4 w-full py-2 text-sm">
            রিভিউ লিখুন
          </button>
        </div>
        <div className="space-y-3">
          {showForm &&
            (state?.ok ? (
              <p className="card bg-green-50 p-4 text-green" role="status">
                {state.message}
              </p>
            ) : (
              <form action={action} className="card space-y-3 p-4">
                <input type="hidden" name="productId" value={productId} />
                <input type="hidden" name="rating" value={score} />
                <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
                <fieldset>
                  <legend className="label">রেটিং</legend>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <button type="button" key={i} onClick={() => setScore(i)} aria-label={`${bnDigits(i)} তারা`} aria-pressed={score === i}>
                        <Star className={`size-7 ${i <= score ? "fill-orange text-orange" : "fill-line text-line"}`} />
                      </button>
                    ))}
                  </div>
                </fieldset>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label>
                    <span className="label">নাম</span>
                    <input name="name" required minLength={2} maxLength={60} className="field" autoComplete="name" />
                  </label>
                  <label>
                    <span className="label">মোবাইল নম্বর (দেখানো হবে না)</span>
                    <input name="phone" required inputMode="tel" className="field" autoComplete="tel" placeholder="01XXXXXXXXX" />
                  </label>
                </div>
                <label className="block">
                  <span className="label">মন্তব্য</span>
                  <textarea name="comment" required minLength={5} maxLength={1000} rows={3} className="field" />
                </label>
                {state && !state.ok && (
                  <p className="text-sm text-red-600" role="alert">
                    {state.message}
                  </p>
                )}
                <button disabled={pending} className="btn-green">
                  {pending ? "পাঠানো হচ্ছে…" : "রিভিউ পাঠান"}
                </button>
              </form>
            ))}
          {reviews.length === 0 ? (
            <p className="card p-6 text-center text-muted">এখনো কোনো রিভিউ নেই। প্রথম রিভিউটি আপনিই লিখুন।</p>
          ) : (
            reviews.map((r) => (
              <article key={r.id} className="card p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Stars value={r.rating} />
                  <span className="font-semibold">{r.name}</span>
                  {r.isVerified && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-green">
                      <BadgeCheck className="size-3.5" aria-hidden /> যাচাইকৃত ক্রেতা
                    </span>
                  )}
                  <time className="ml-auto text-xs text-muted" dateTime={r.createdAt}>
                    {new Date(r.createdAt).toLocaleDateString("bn-BD", { day: "numeric", month: "long", year: "numeric" })}
                  </time>
                </div>
                <p className="mt-2 text-[15px] leading-7 whitespace-pre-line">{r.comment}</p>
              </article>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
