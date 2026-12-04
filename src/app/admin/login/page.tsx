import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getStaff } from "@/lib/session";
import { Mark } from "@/components/shop/logo";
import { StaffLoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function AdminLogin({ searchParams }: PageProps<"/admin/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "/admin";
  if (await getStaff()) redirect(next.startsWith("/admin") ? next : "/admin");
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <Mark className="h-12 w-auto" />
          <h1 className="text-lg font-semibold">Gramer Swad admin</h1>
          <p className="text-sm text-muted">Sign in with your staff account.</p>
        </div>
        <div className="rounded-xl border border-line bg-white p-5 shadow-card">
          <StaffLoginForm next={next} />
        </div>
      </div>
    </main>
  );
}
