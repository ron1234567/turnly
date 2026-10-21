"use client";

import { useActionState } from "react";
import { login, register } from "@/app/actions/auth";
import type { Dictionary } from "@/i18n/dictionaries/en";
import type { Locale } from "@/i18n/config";
import { SubmitButton } from "./submit-button";
import { Alert, Field, Input } from "./ui";

type Props = { locale: Locale; t: Dictionary["auth"]; next?: string; defaultRole?: "CLIENT" | "PRO" };

export function LoginForm({ locale, t, next }: Props) {
  const [state, action] = useActionState(login, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      {next && <input type="hidden" name="next" value={next} />}
      {state?.error && <Alert tone="danger">{state.error}</Alert>}
      <Field label={t.email}>
        <Input name="email" type="email" autoComplete="email" required defaultValue={state?.fields?.email} dir="ltr" />
      </Field>
      <Field label={t.password}>
        <Input name="password" type="password" autoComplete="current-password" required dir="ltr" />
      </Field>
      <SubmitButton size="lg">{t.submitLogin}</SubmitButton>
    </form>
  );
}

export function RegisterForm({ locale, t, next, defaultRole = "CLIENT" }: Props) {
  const [state, action] = useActionState(register, undefined);
  const role = state?.fields?.role || defaultRole;
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      {next && <input type="hidden" name="next" value={next} />}
      {state?.error && <Alert tone="danger">{state.error}</Alert>}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium">{t.iAm}</legend>
        {(["CLIENT", "PRO"] as const).map((value) => (
          <label
            key={value}
            className="flex cursor-pointer items-center gap-3 rounded-lg border border-line px-3 py-2.5 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand/5"
          >
            <input type="radio" name="role" value={value} defaultChecked={role === value} className="accent-brand" />
            {value === "CLIENT" ? t.client : t.professional}
          </label>
        ))}
      </fieldset>

      <Field label={t.name}>
        <Input name="name" autoComplete="name" required minLength={2} defaultValue={state?.fields?.name} />
      </Field>
      <Field label={t.email}>
        <Input name="email" type="email" autoComplete="email" required defaultValue={state?.fields?.email} dir="ltr" />
      </Field>
      <Field label={t.phone}>
        <Input name="phone" type="tel" autoComplete="tel" defaultValue={state?.fields?.phone} dir="ltr" />
      </Field>
      <Field label={t.password} hint={t.passwordHint}>
        <Input name="password" type="password" autoComplete="new-password" required minLength={8} dir="ltr" />
      </Field>
      <SubmitButton size="lg">{t.submitRegister}</SubmitButton>
    </form>
  );
}
