import Link from "next/link";
import { Banknote, HandCoins, Leaf, Mail, MapPin, Phone, RotateCcw } from "lucide-react";
import { getFooterPages, getNavCategories } from "@/lib/catalog";
import { getCachedSettings } from "@/lib/settings-cache";
import { bnDigits } from "@/lib/bn";
import { Logo } from "./logo";

export async function Footer() {
  const [cats, pages, s] = await Promise.all([getNavCategories(), getFooterPages(), getCachedSettings()]);
  const promises = [
    { icon: HandCoins, title: "গ্রামের দামে", text: "দালাল ছাড়া, সরাসরি গ্রাম থেকে" },
    { icon: Banknote, title: "ক্যাশ অন ডেলিভারি", text: "৬৪ জেলায়, পণ্য হাতে পেয়ে টাকা" },
    { icon: RotateCcw, title: "সহজ রিটার্ন", text: "সমস্যা হলে সঙ্গে সঙ্গে ফেরত" },
    { icon: Leaf, title: "খাঁটি ও ভেজালমুক্ত", text: "সরাসরি উৎস থেকে" },
  ];
  return (
    <footer className="mt-12 bg-green-dark text-cream/90">
      <div className="border-b border-white/10 bg-green">
        <ul className="container-x grid grid-cols-2 gap-4 py-5 lg:grid-cols-4">
          {promises.map((p) => (
            <li key={p.title} className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/10">
                <p.icon className="size-5 text-white" aria-hidden />
              </span>
              <span>
                <span className="block text-[15px] font-semibold text-white">{p.title}</span>
                <span className="block text-[13px] text-cream/75">{p.text}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="container-x grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Logo reverse />
          <p className="mt-3 text-sm leading-6 text-cream/75">{s.tagline}। কৃষক, গাছি আর মৌয়ালদের কাছ থেকে সরাসরি আপনার রান্নাঘরে — মাঝখানে কোনো দালাল নেই।</p>
          {s.facebookUrl && (
            <a href={s.facebookUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm text-white underline underline-offset-2">
              ফেসবুক পেজ
            </a>
          )}
        </div>
        <div>
          <h2 className="mb-3 text-base font-semibold text-white">ক্যাটাগরি</h2>
          <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
            {cats.map((c) => (
              <li key={c.id}>
                <Link href={`/collections/${c.slug}`} className="hover:text-white hover:underline">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="mb-3 text-base font-semibold text-white">সাহায্য</h2>
          <ul className="space-y-1.5 text-sm">
            <li>
              <Link href="/track" className="hover:text-white hover:underline">
                অর্ডার ট্র্যাক করুন
              </Link>
            </li>
            {pages.map((p) => (
              <li key={p.slug}>
                <Link href={`/pages/${p.slug}`} className="hover:text-white hover:underline">
                  {p.title}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/contact" className="hover:text-white hover:underline">
                যোগাযোগ
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <h2 className="mb-3 text-base font-semibold text-white">যোগাযোগ</h2>
          <ul className="space-y-2 text-sm">
            {s.hotline && (
              <li className="flex items-start gap-2">
                <Phone className="mt-0.5 size-4 shrink-0" aria-hidden />
                <a href={`tel:${s.hotline}`} className="hover:text-white">
                  {bnDigits(s.hotline)}
                </a>
              </li>
            )}
            {s.email && (
              <li className="flex items-start gap-2">
                <Mail className="mt-0.5 size-4 shrink-0" aria-hidden />
                <a href={`mailto:${s.email}`} className="break-all hover:text-white">
                  {s.email}
                </a>
              </li>
            )}
            {s.address && (
              <li className="flex items-start gap-2">
                <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>{s.address}</span>
              </li>
            )}
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-x flex flex-col gap-2 py-4 text-xs text-cream/65 sm:flex-row sm:items-center sm:justify-between">
          <p>© {bnDigits(new Date().getFullYear())} {s.companyName || s.storeName}। সর্বস্বত্ব সংরক্ষিত।</p>
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            {s.tradeLicense && <span>ট্রেড লাইসেন্স: {s.tradeLicense}</span>}
            {s.tin && <span>TIN/VAT: {s.tin}</span>}
            {s.dbid && <span>DBID: {s.dbid}</span>}
          </p>
        </div>
      </div>
    </footer>
  );
}
