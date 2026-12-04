"use client";

import Link from "next/link";

export default function ShopError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="container-x flex flex-col items-center py-20 text-center">
      <h1 className="text-2xl font-bold">দুঃখিত, কিছু একটা সমস্যা হয়েছে</h1>
      <p className="mt-1 text-muted">একটু পরে আবার চেষ্টা করুন।</p>
      <div className="mt-5 flex gap-3">
        <button onClick={reset} className="btn-green">
          আবার চেষ্টা করুন
        </button>
        <Link href="/" className="btn-outline">
          হোমে যান
        </Link>
      </div>
    </div>
  );
}
