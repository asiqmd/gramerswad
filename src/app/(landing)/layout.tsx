import Link from "next/link";
import { Phone } from "lucide-react";
import { Logo } from "@/components/shop/logo";
import { Analytics } from "@/components/shop/analytics";
import { getCachedSettings } from "@/lib/settings-cache";
import { bnDigits } from "@/lib/bn";

export const dynamic = "force-dynamic";

/** Sales pages: no menu or search to wander off to, just the logo, a call button and the legal footer. */
export default async function LandingLayout({ children }: { children: React.ReactNode }) {
  const s = await getCachedSettings();
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
        <div className="container-x flex h-14 items-center justify-between gap-3 sm:h-16">
          <Logo />
          {s.hotline && (
            <a href={`tel:${s.hotline}`} className="inline-flex items-center gap-2 rounded-full border border-green px-3 py-1.5 text-sm font-semibold text-green hover:bg-green hover:text-white">
              <Phone className="size-4" aria-hidden />
              <span className="hidden sm:inline">ফোনে অর্ডার:</span> {bnDigits(s.hotline)}
            </a>
          )}
        </div>
      </header>
      <main id="main">{children}</main>
      <footer className="bg-green-dark pb-24 text-cream/80 lg:pb-0">
        <div className="container-x flex flex-col gap-3 py-6 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {bnDigits(new Date().getFullYear())} {s.companyName || s.storeName} · {s.tagline}
          </p>
          <nav className="flex flex-wrap gap-x-4 gap-y-1" aria-label="নীতিমালা">
            <Link href="/" className="hover:text-white hover:underline">
              সব পণ্য
            </Link>
            <Link href="/pages/terms" className="hover:text-white hover:underline">
              শর্তাবলি
            </Link>
            <Link href="/pages/refund" className="hover:text-white hover:underline">
              রিটার্ন নীতি
            </Link>
            <Link href="/pages/privacy" className="hover:text-white hover:underline">
              গোপনীয়তা
            </Link>
            <Link href="/track" className="hover:text-white hover:underline">
              অর্ডার ট্র্যাক
            </Link>
          </nav>
        </div>
        {(s.address || s.tradeLicense || s.tin || s.dbid) && (
          <div className="border-t border-white/10">
            <p className="container-x flex flex-wrap gap-x-4 gap-y-1 py-3 text-xs text-cream/60">
              {s.address && <span>{s.address}</span>}
              {s.tradeLicense && <span>ট্রেড লাইসেন্স: {s.tradeLicense}</span>}
              {s.tin && <span>TIN/VAT: {s.tin}</span>}
              {s.dbid && <span>DBID: {s.dbid}</span>}
            </p>
          </div>
        )}
      </footer>
      <Analytics />
    </>
  );
}
