"use client";

import { createContext, useContext, useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { toast } from "./toast";

export type Result = { ok: boolean; message: string; fieldErrors?: Record<string, string>; data?: unknown };
type FormAction = (fd: FormData) => Promise<Result>;

const FieldErrors = createContext<Record<string, string>>({});
export const useFieldError = (name: string) => useContext(FieldErrors)[name];

/**
 * Form bound to an admin server action. Shows the result as a toast, keeps field errors next
 * to their inputs, and optionally resets or navigates on success.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess,
  redirectTo,
  onSuccess,
  silentSuccess,
  id,
}: {
  action: FormAction;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  redirectTo?: string | ((r: Result) => string | null);
  onSuccess?: (r: Result) => void;
  silentSuccess?: boolean;
  id?: string;
}) {
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  return (
    <FieldErrors.Provider value={errors}>
      <form
        id={id}
        ref={ref}
        className={className}
        aria-busy={pending}
        onSubmit={(e) => {
          e.preventDefault();
          if (pending) return;
          const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
          start(async () => {
            const r = await action(fd);
            setErrors(r.fieldErrors ?? {});
            if (!r.ok || !silentSuccess) toast(r.ok, r.message);
            if (r.ok) {
              if (resetOnSuccess) ref.current?.reset();
              onSuccess?.(r);
              const to = typeof redirectTo === "function" ? redirectTo(r) : redirectTo;
              if (to) router.push(to);
            }
          });
        }}
      >
        <fieldset disabled={pending} className="contents">
          {children}
        </fieldset>
      </form>
    </FieldErrors.Provider>
  );
}

export function Submit({ children, className = "btn-green", pendingText, name, value }: { children: ReactNode; className?: string; pendingText?: string; name?: string; value?: string }) {
  // the surrounding <fieldset disabled> handles pending; this shows a spinner via aria-busy on the form
  return (
    <button type="submit" name={name} value={value} className={className}>
      <LoaderCircle className="hidden size-4 animate-spin in-aria-busy:inline" aria-hidden />
      <span className={pendingText ? "in-aria-busy:hidden" : ""}>{children}</span>
      {pendingText && <span className="hidden in-aria-busy:inline">{pendingText}</span>}
    </button>
  );
}

export function FieldError({ name }: { name: string }) {
  const msg = useFieldError(name);
  return msg ? <span className="mt-1 block text-xs text-red-600">{msg}</span> : null;
}

// ───────── confirm dialog + action button ─────────

export type ConfirmSpec = {
  title: string;
  body?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  /** extra inputs shown in the dialog; their values are sent to the action */
  fields?: ReactNode;
};

export function ActionButton({
  action,
  children,
  className = "btn-outline",
  confirm,
  disabled,
  title,
  redirectTo,
  hidden,
}: {
  action: FormAction;
  children: ReactNode;
  className?: string;
  confirm?: ConfirmSpec;
  disabled?: boolean;
  title?: string;
  redirectTo?: string;
  hidden?: Record<string, string | number>;
}) {
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const router = useRouter();

  const exec = (fd: FormData) => {
    if (hidden) for (const [k, v] of Object.entries(hidden)) fd.set(k, String(v));
    start(async () => {
      const r = await action(fd);
      toast(r.ok, r.message);
      if (r.ok) {
        setOpen(false);
        if (redirectTo) router.push(redirectTo);
      }
    });
  };

  return (
    <>
      <button
        type="button"
        title={title}
        disabled={disabled || pending}
        className={className}
        onClick={() => (confirm ? setOpen(true) : exec(new FormData()))}
      >
        {pending && !open && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
        {children}
      </button>
      {confirm && open && <ConfirmDialog spec={confirm} pending={pending} onCancel={() => setOpen(false)} onConfirm={exec} />}
    </>
  );
}

export function ConfirmDialog({ spec, pending, onCancel, onConfirm }: { spec: ConfirmSpec; pending: boolean; onCancel: () => void; onConfirm: (fd: FormData) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!pending) onCancel();
      }}
      onClick={(e) => {
        if (e.target === ref.current && !pending) onCancel();
      }}
      className="admin m-auto w-[min(92vw,440px)] rounded-xl p-0 text-ink shadow-pop backdrop:bg-black/40"
    >
      <form
        className="space-y-4 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          onConfirm(new FormData(e.currentTarget));
        }}
      >
        <h2 id={titleId} className="text-base font-semibold">
          {spec.title}
        </h2>
        {spec.body && <div className="text-sm text-muted">{spec.body}</div>}
        {spec.fields && <fieldset disabled={pending} className="space-y-3">{spec.fields}</fieldset>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn-ghost text-sm" onClick={onCancel} disabled={pending}>
            Cancel
          </button>
          <button type="submit" autoFocus={!spec.fields} disabled={pending} className={`${spec.danger ? "btn bg-red-600 text-white hover:bg-red-700" : "btn-green"} text-sm`}>
            {pending && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
            {spec.confirmLabel ?? "Confirm"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

/** Select that submits its form when changed (filters). */
export function AutoSubmitSelect(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}

/** Button that opens a dialog with a form bound to a server action; closes on success. */
export function FormDialog({
  trigger,
  triggerClass = "btn-outline text-sm",
  title,
  action,
  children,
  submitLabel = "Save",
  wide,
}: {
  trigger: ReactNode;
  triggerClass?: string;
  title: string;
  action: FormAction;
  children: ReactNode;
  submitLabel?: string;
  wide?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <>
      <button type="button" className={triggerClass} onClick={() => setOpen(true)}>
        {trigger}
      </button>
      <dialog
        ref={ref}
        aria-labelledby={titleId}
        onClose={() => setOpen(false)}
        onClick={(e) => e.target === ref.current && setOpen(false)}
        className={`admin m-auto max-h-[90vh] rounded-xl p-0 text-ink shadow-pop backdrop:bg-black/40 ${wide ? "w-[min(94vw,720px)]" : "w-[min(94vw,480px)]"}`}
      >
        {open && (
          <ActionForm action={action} onSuccess={() => setOpen(false)} className="flex max-h-[90vh] flex-col">
            <h2 id={titleId} className="border-b border-line px-5 py-3 text-base font-semibold">
              {title}
            </h2>
            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">{children}</div>
            <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
              <button type="button" className="btn-ghost text-sm" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <Submit className="btn-green text-sm">{submitLabel}</Submit>
            </div>
          </ActionForm>
        )}
      </dialog>
    </>
  );
}

/** Labelled input that shows its server-side field error. */
export function Field({ label, name, hint, className = "", ...rest }: { label: ReactNode; name: string; hint?: ReactNode } & React.InputHTMLAttributes<HTMLInputElement>) {
  const error = useFieldError(name);
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      <input name={name} {...rest} className={`field text-sm ${error ? "field-error" : ""} ${rest.type === "checkbox" ? "" : ""}`} />
      {hint && !error && <span className="mt-1 block text-xs text-muted">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  );
}

export function Check({ label, name, defaultChecked, hint }: { label: ReactNode; name: string; defaultChecked?: boolean; hint?: ReactNode }) {
  return (
    <label className="flex items-start gap-2.5 text-sm">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-0.5 size-4 accent-green" />
      <span>
        {label}
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
    </label>
  );
}
