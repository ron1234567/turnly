"use client";

import { useActionState } from "react";
import type { DangerState } from "@/app/actions/account";
import type { Locale } from "@/i18n/config";
import { SubmitButton } from "./submit-button";
import { Alert, Field, Input } from "./ui";

type Props = {
  locale: Locale;
  action: (state: DangerState, formData: FormData) => Promise<DangerState>;
  title: string;
  text: string;
  /** e.g. how many upcoming appointments will be cancelled. */
  consequence?: string;
  confirmLabel: string;
  passwordLabel: string;
  understandLabel: string;
};

/** A destructive action behind password re-entry and an explicit "I understand" box. */
export function DangerZone({ locale, action, title, text, consequence, confirmLabel, passwordLabel, understandLabel }: Props) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <section className="rounded-2xl border border-danger/40 bg-surface p-5">
      <h2 className="text-lg font-semibold text-danger">{title}</h2>
      <p className="mt-1 text-sm text-muted">{text}</p>
      {consequence && <p className="mt-2 text-sm font-medium">{consequence}</p>}
      <form action={formAction} className="mt-4 flex flex-col gap-4">
        <input type="hidden" name="locale" value={locale} />
        {state?.error && <Alert tone="danger">{state.error}</Alert>}
        <Field label={passwordLabel} className="max-w-sm">
          <Input name="password" type="password" autoComplete="current-password" required dir="ltr" />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="understand" required className="accent-danger" />
          {understandLabel}
        </label>
        <div>
          <SubmitButton variant="danger">{confirmLabel}</SubmitButton>
        </div>
      </form>
    </section>
  );
}
