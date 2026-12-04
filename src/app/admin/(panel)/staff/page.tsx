import type { Metadata } from "next";
import { Pencil, UserPlus } from "lucide-react";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { PageHeader, Pill, fmtDate } from "@/components/admin/ui";
import { Check, Field, FormDialog } from "@/components/admin/forms";
import { createStaffAction, updateStaffAction } from "./actions";

export const metadata: Metadata = { title: "Staff" };

const ROLE_HELP: Record<string, string> = {
  OWNER: "Everything, including settings, staff and reports",
  MANAGER: "Orders, products, stock, customers, marketing, reports",
  PACKER: "Orders, packing, courier and stock only; no sales figures",
};

function RoleSelect({ value }: { value?: string }) {
  return (
    <fieldset>
      <legend className="label">Role</legend>
      <div className="space-y-2">
        {Object.entries(ROLE_HELP).map(([r, h]) => (
          <label key={r} className="flex items-start gap-2.5 text-sm">
            <input type="radio" name="role" value={r} defaultChecked={(value ?? "MANAGER") === r} className="mt-0.5 size-4 accent-green" />
            <span>
              <span className="capitalize">{r.toLowerCase()}</span>
              <span className="block text-xs text-muted">{h}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default async function StaffPage() {
  const me = await requireStaff(["OWNER"]);
  const staff = await db.staffUser.findMany({ orderBy: [{ isActive: "desc" }, { role: "asc" }, { name: "asc" }] });
  return (
    <>
      <PageHeader
        title="Staff"
        subtitle="Everyone signs in with their own account, so the activity log shows who did what."
        actions={
          <FormDialog trigger={<><UserPlus className="size-4" /> Add staff</>} triggerClass="btn-green text-sm" title="Add staff member" action={createStaffAction} submitLabel="Create account">
            <Field label="Name" name="name" required />
            <Field label="Email (used to sign in)" name="email" type="email" required autoComplete="off" />
            <Field label="Temporary password" name="password" type="text" required minLength={10} autoComplete="new-password" hint="At least 10 characters. They can change it under My account." />
            <RoleSelect />
          </FormDialog>
        }
      />
      <ul className="divide-y divide-line rounded-xl border border-line bg-white">
        {staff.map((s) => (
          <li key={s.id} className={`flex items-center gap-3 px-4 py-3 text-sm ${s.isActive ? "" : "bg-stone-50 text-muted"}`}>
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-green-50 font-semibold text-green">{s.name.slice(0, 1).toUpperCase()}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium">
                {s.name} {s.id === me.id && <span className="text-xs font-normal text-muted">(you)</span>}
              </span>
              <span className="block truncate text-xs text-muted">{s.email}</span>
            </span>
            <Pill tone={s.role === "OWNER" ? "violet" : s.role === "MANAGER" ? "sky" : "stone"}>{s.role.toLowerCase()}</Pill>
            {!s.isActive && <Pill tone="red">Disabled</Pill>}
            <span className="hidden w-36 text-right text-xs text-muted md:inline">{s.lastLoginAt ? `Last in ${fmtDate(s.lastLoginAt)}` : "Never signed in"}</span>
            <FormDialog trigger={<Pencil className="size-4" />} triggerClass="btn-ghost px-2 py-1" title={`Edit ${s.name}`} action={updateStaffAction.bind(null, s.id)}>
              <Field label="Name" name="name" defaultValue={s.name} required />
              <RoleSelect value={s.role} />
              <Check name="isActive" label="Can sign in" defaultChecked={s.isActive} hint="Untick when someone leaves. Their history stays." />
              <Field label="Set a new password" name="newPassword" type="text" minLength={10} autoComplete="new-password" hint="Leave empty to keep the current one." />
            </FormDialog>
          </li>
        ))}
      </ul>
    </>
  );
}
