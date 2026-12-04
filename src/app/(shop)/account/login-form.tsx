"use client";

import { useActionState } from "react";
import { LoaderCircle } from "lucide-react";
import { loginAction, type LoginState } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, null);
  const codeStep = state?.step === "code";
  return (
    <form action={action} className="card mx-auto max-w-sm space-y-4 p-5">
      <div>
        <h1 className="text-xl font-bold">আমার অর্ডার</h1>
        <p className="mt-1 text-sm text-muted">মোবাইল নম্বর দিন, এসএমএসে একটি কোড পাঠানো হবে। কোনো পাসওয়ার্ড লাগবে না।</p>
      </div>
      <label className="block">
        <span className="label">মোবাইল নম্বর</span>
        <input
          name="phone"
          defaultValue={state?.phone ?? ""}
          readOnly={codeStep}
          required
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="01XXXXXXXXX"
          className={`field ${codeStep ? "bg-cream" : ""}`}
        />
      </label>
      {codeStep && (
        <label className="block">
          <span className="label">এসএমএস কোড</span>
          <input name="code" autoFocus required inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="৬ সংখ্যার কোড" className="field text-center text-xl tracking-[0.3em] placeholder:text-base placeholder:tracking-normal" />
          {state?.message && <span className="mt-1 block text-xs text-muted">{state.message}</span>}
          {state?.devCode && <span className="mt-1 block text-xs text-muted">ডেভেলপমেন্ট মোড — কোড: {state.devCode}</span>}
        </label>
      )}
      {state?.error && (
        <p className="text-sm text-red-600" role="alert">
          {state.error}
        </p>
      )}
      <button disabled={pending} className="btn-green w-full py-3">
        {pending && <LoaderCircle className="size-4 animate-spin" />}
        {codeStep ? "প্রবেশ করুন" : "কোড পাঠান"}
      </button>
      {codeStep && (
        <button name="resend" value="1" formNoValidate className="w-full text-sm text-green underline">
          আবার কোড পাঠান
        </button>
      )}
    </form>
  );
}
