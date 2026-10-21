"use client";

import { useActionState } from "react";
import { saveService } from "@/app/actions/pro";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { SubmitButton } from "../submit-button";
import { Alert, Field, Input, Select, Textarea } from "../ui";

type Service = {
  id: string;
  name: string;
  description: string;
  durationMin: number;
  bufferMin: number;
  priceCents: number;
  currency: string;
};

export function ServiceForm({
  locale,
  t,
  service,
}: {
  locale: Locale;
  t: Pick<Dictionary, "services" | "common">;
  service?: Service;
}) {
  const [state, action] = useActionState(saveService, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      {service && <input type="hidden" name="id" value={service.id} />}
      {state?.error && <Alert tone="danger">{state.error}</Alert>}
      {state?.ok && service && <Alert>{t.common.saved}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.services.name} className="sm:col-span-2">
          <Input name="name" required minLength={2} maxLength={80} defaultValue={service?.name} />
        </Field>
        <Field label={`${t.services.description} (${t.common.optional})`} className="sm:col-span-2">
          <Textarea name="description" rows={2} maxLength={500} defaultValue={service?.description} />
        </Field>
        <Field label={t.services.duration}>
          <Input name="durationMin" type="number" required min={5} max={480} step={5} defaultValue={service?.durationMin ?? 30} />
        </Field>
        <Field label={t.services.buffer}>
          <Input name="bufferMin" type="number" required min={0} max={120} step={5} defaultValue={service?.bufferMin ?? 0} />
        </Field>
        <Field label={t.services.price}>
          <Input
            name="price"
            type="number"
            required
            min={0}
            step="0.01"
            defaultValue={service ? service.priceCents / 100 : 0}
          />
        </Field>
        <Field label={t.services.currency}>
          <Select name="currency" defaultValue={service?.currency ?? "ILS"}>
            {["ILS", "USD", "EUR", "GBP"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
      </div>
      <div>
        <SubmitButton>{service ? t.common.save : t.services.add}</SubmitButton>
      </div>
    </form>
  );
}
