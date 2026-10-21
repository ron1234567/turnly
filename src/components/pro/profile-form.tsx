"use client";

import { useActionState, useState } from "react";
import { saveProfile } from "@/app/actions/pro";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { slugify } from "@/lib/format";
import { SubmitButton } from "../submit-button";
import { Alert, Field, Input, Select, Textarea } from "../ui";

type Values = {
  displayName: string;
  slug: string;
  categoryId: string;
  city: string;
  address: string;
  timezone: string;
  bio: string;
  cancellationPolicyHours: number;
  minNoticeMinutes: number;
  bookingWindowDays: number;
};

type Props = {
  locale: Locale;
  t: Pick<Dictionary, "profile" | "settings" | "common" | "onboarding">;
  categories: { id: string; name: string }[];
  timezones: string[];
  initial?: Values;
};

export function ProfileForm({ locale, t, categories, timezones, initial }: Props) {
  const [state, action] = useActionState(saveProfile, undefined);
  const editing = Boolean(initial);
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(editing);
  const err = (name: string) => state?.fieldErrors?.[name];

  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="locale" value={locale} />
      {state?.error && <Alert tone="danger">{state.error}</Alert>}
      {state?.ok && <Alert>{t.common.saved}</Alert>}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t.profile.displayName} error={err("displayName")}>
          <Input
            name="displayName"
            required
            minLength={2}
            defaultValue={initial?.displayName}
            aria-invalid={Boolean(err("displayName"))}
            onChange={(e) => {
              if (!slugTouched) setSlug(slugify(e.target.value));
            }}
          />
        </Field>
        <Field label={t.profile.slug} hint={t.profile.slugHint.replace("{slug}", slug || "…")} error={err("slug")}>
          <Input
            name="slug"
            dir="ltr"
            required
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            minLength={3}
            value={slug}
            aria-invalid={Boolean(err("slug"))}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(e.target.value.toLowerCase());
            }}
          />
        </Field>
        <Field label={t.profile.category} error={err("categoryId")}>
          <Select name="categoryId" required defaultValue={initial?.categoryId ?? ""}>
            <option value="" disabled>
              —
            </option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t.profile.timezone} error={err("timezone")}>
          <Select name="timezone" required defaultValue={initial?.timezone ?? "Asia/Jerusalem"} dir="ltr">
            {(initial && !timezones.includes(initial.timezone) ? [initial.timezone, ...timezones] : timezones).map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t.profile.city}>
          <Input name="city" defaultValue={initial?.city} />
        </Field>
        <Field label={t.profile.address}>
          <Input name="address" defaultValue={initial?.address} />
        </Field>
      </div>
      <Field label={t.profile.bio}>
        <Textarea name="bio" rows={5} maxLength={2000} defaultValue={initial?.bio} />
      </Field>

      {initial && (
        <fieldset className="grid gap-5 border-t border-line pt-5 sm:grid-cols-3">
          <legend className="mb-3 font-semibold">{t.settings.policies}</legend>
          <Field label={t.settings.cancellationHours}>
            <Input name="cancellationPolicyHours" type="number" min={0} max={336} defaultValue={initial.cancellationPolicyHours} />
          </Field>
          <Field label={t.settings.minNotice}>
            <Input name="minNoticeMinutes" type="number" min={0} max={10080} defaultValue={initial.minNoticeMinutes} />
          </Field>
          <Field label={t.settings.bookingWindow}>
            <Input name="bookingWindowDays" type="number" min={1} max={365} defaultValue={initial.bookingWindowDays} />
          </Field>
        </fieldset>
      )}

      <div>
        <SubmitButton size="lg">{editing ? t.common.save : t.onboarding.submit}</SubmitButton>
      </div>
    </form>
  );
}
