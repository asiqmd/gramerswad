import type { Metadata, Viewport } from "next";
import { Anek_Bangla, Hind_Siliguri, Noto_Serif_Bengali } from "next/font/google";
import "./globals.css";

const body = Hind_Siliguri({
  weight: ["400", "500", "600", "700"],
  subsets: ["bengali", "latin"],
  variable: "--font-body",
  display: "swap",
});
const head = Anek_Bangla({
  weight: ["600", "700", "800"],
  subsets: ["bengali", "latin"],
  variable: "--font-head",
  display: "swap",
});
const wordmark = Noto_Serif_Bengali({
  weight: ["800"],
  subsets: ["bengali"],
  variable: "--font-wordmark",
  display: "swap",
  preload: false,
});

const site = process.env.SITE_URL || "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "গ্রামের স্বাদ — গ্রামের স্বাদ, গ্রামের দামে", template: "%s | গ্রামের স্বাদ" },
  description: "ঘানি ভাঙা সরিষার তেল, খাঁটি মধু, খেজুর গুড়, গাওয়া ঘি, দেশি চাল-ডাল — সরাসরি গ্রাম থেকে, গ্রামের দামে। সারা দেশে ক্যাশ অন ডেলিভারি।",
  icons: { icon: "/brand/favicon.svg", apple: "/brand/app-icon.svg" },
  openGraph: { type: "website", locale: "bn_BD", siteName: "গ্রামের স্বাদ", images: ["/img/village.jpg"] },
  // Meta Business → Brand safety → Domains: the code from the meta-tag option
  ...(process.env.FB_DOMAIN_VERIFICATION ? { other: { "facebook-domain-verification": process.env.FB_DOMAIN_VERIFICATION } } : {}),
};

export const viewport: Viewport = {
  themeColor: "#1D5A2C",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bn" className={`${body.variable} ${head.variable} ${wordmark.variable}`}>
      <body>{children}</body>
    </html>
  );
}
