"use client";

import { useActionState } from "react";
import { LoaderCircle } from "lucide-react";
import { staffLogin, type LoginState } from "./actions";

export function StaffLoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(staffLogin, null);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <label className="block">
        <span className="label">Email</span>
        <input name="email" type="email" required autoComplete="username" autoFocus defaultValue={state?.email} className="field" />
      </label>
      <label className="block">
        <span className="label">Password</span>
        <input name="password" type="password" required autoComplete="current-password" className="field" />
      </label>
      {state?.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          {state.error}
        </p>
      )}
      <button disabled={pending} className="btn-green w-full">
        {pending && <LoaderCircle className="size-4 animate-spin" />} Sign in
      </button>
    </form>
  );
}
