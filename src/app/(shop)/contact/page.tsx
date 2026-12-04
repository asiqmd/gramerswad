import type { Metadata } from "next";
import { Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { getCachedSettings } from "@/lib/settings-cache";
import { bnDigits } from "@/lib/bn";

export const metadata: Metadata = { title: "যোগাযোগ" };

export default async function ContactPage() {
  const s = await getCachedSettings();
  const rows = [
    s.hotline && { icon: Phone, label: "হটলাইন", value: bnDigits(s.hotline), href: `tel:${s.hotline}` },
    s.whatsapp && { icon: MessageCircle, label: "হোয়াটসঅ্যাপ", value: bnDigits(s.whatsapp), href: `https://wa.me/${s.whatsapp}` },
    s.email && { icon: Mail, label: "ইমেইল", value: s.email, href: `mailto:${s.email}` },
    s.address && { icon: MapPin, label: "ঠিকানা", value: s.address },
    { icon: Clock, label: "সময়", value: "প্রতিদিন সকাল ৯টা – রাত ৯টা" },
  ].filter(Boolean) as { icon: typeof Phone; label: string; value: string; href?: string }[];
  const legal = [
    ["প্রতিষ্ঠান", s.companyName],
    ["ট্রেড লাইসেন্স", s.tradeLicense],
    ["TIN / VAT", s.tin],
    ["DBID", s.dbid],
  ].filter(([, v]) => v);
  return (
    <div className="container-x max-w-3xl pt-6">
      <h1 className="text-2xl font-extrabold text-green sm:text-3xl">যোগাযোগ</h1>
      <p className="mt-1 text-muted">অর্ডার, পণ্য বা যেকোনো অভিযোগ — আমরা ৭২ ঘণ্টার মধ্যে সমাধান করি।</p>
      <ul className="card mt-5 divide-y divide-line">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center gap-4 p-4">
            <span className="grid size-11 place-items-center rounded-full bg-green-50">
              <r.icon className="size-5 text-green" aria-hidden />
            </span>
            <div>
              <p className="text-sm text-muted">{r.label}</p>
              {r.href ? (
                <a href={r.href} className="text-lg font-semibold hover:text-green" target={r.href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer">
                  {r.value}
                </a>
              ) : (
                <p className="text-lg font-semibold">{r.value}</p>
              )}
            </div>
          </li>
        ))}
      </ul>
      {legal.length > 0 && (
        <dl className="card mt-4 grid gap-2 p-4 text-sm sm:grid-cols-3">
          {legal.map(([k, v]) => (
            <div key={k}>
              <dt className="text-muted">{k}</dt>
              <dd className="font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
