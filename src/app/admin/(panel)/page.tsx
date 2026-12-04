import type { Metadata } from "next";
import { requireStaff } from "@/lib/session";
import { PageHeader } from "@/components/admin/ui";
import { Dashboard } from "./dashboard";

export const metadata: Metadata = { title: "Dashboard" };

export default async function AdminHome() {
  const staff = await requireStaff();
  return (
    <>
      <PageHeader title={`Hello, ${staff.name.split(" ")[0]}`} subtitle="Here's what needs attention today." />
      <Dashboard role={staff.role} />
    </>
  );
}
