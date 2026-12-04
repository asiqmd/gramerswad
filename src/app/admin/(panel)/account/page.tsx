import type { Metadata } from "next";
import { requireStaff } from "@/lib/session";
import { PageHeader, Panel } from "@/components/admin/ui";
import { ActionForm, Field, Submit } from "@/components/admin/forms";
import { changeOwnPasswordAction } from "../staff/actions";

export const metadata: Metadata = { title: "My account" };

export default async function AccountPage() {
  const me = await requireStaff();
  return (
    <>
      <PageHeader title="My account" subtitle={`${me.name} · ${me.email} · ${me.role.toLowerCase()}`} />
      <Panel title="Change password" className="max-w-md">
        <ActionForm action={changeOwnPasswordAction} resetOnSuccess className="space-y-3">
          <Field label="Current password" name="current" type="password" required autoComplete="current-password" />
          <Field label="New password" name="next" type="password" required minLength={10} autoComplete="new-password" hint="At least 10 characters." />
          <Field label="New password again" name="again" type="password" required autoComplete="new-password" />
          <Submit className="btn-green text-sm">Change password</Submit>
        </ActionForm>
      </Panel>
    </>
  );
}
