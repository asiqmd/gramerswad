import type { Metadata } from "next";
import { Toaster } from "@/components/admin/toast";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Gramer Swad Admin" },
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default function AdminRoot({ children }: LayoutProps<"/admin">) {
  return (
    <div lang="en" className="admin min-h-screen bg-stone-50 text-ink">
      {children}
      <Toaster />
    </div>
  );
}
