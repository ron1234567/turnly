"use client";

import { useActionState, useState } from "react";
import { addException, saveWeeklyHours } from "@/app/actions/pro";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { SubmitButton } from "../submit-button";
import { Alert, Button, Field, Input } from "../ui";

type Range = { start: string; end: string };
type T = Pick<Dictionary, "availability" | "common">;

export function WeeklyHoursEditor({
  locale,
  t,
  order,
  initial,
}: {
  locale: Locale;
  t: T;
  order: number[];
  initial: Record<number, Range[]>;
}) {
  const [hours, setHours] = useState<Record<number, Range[]>>(initial);
  const [state, action] = useActionState(saveWeeklyHours, undefined);

  const update = (weekday: number, ranges: Range[]) => setHours((h) => ({ ...h, [weekday]: ranges }));
  const payload = JSON.stringify(
    order.flatMap((weekday) => (hours[weekday] ?? []).map((r) => ({ weekday, ...r }))),
  );

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="hours" value={payload} />
      {state?.error && <Alert tone="danger">{state.error}</Alert>}
      {state?.ok && <Alert>{t.common.saved}</Alert>}

      <ul className="flex flex-col divide-y divide-line">
        {order.map((weekday) => {
          const ranges = hours[weekday] ?? [];
          return (
            <li key={weekday} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start">
              <span className="w-28 shrink-0 pt-2 font-medium">{t.availability.weekdays[weekday]}</span>
              <div className="flex flex-1 flex-col gap-2">
                {ranges.length === 0 && <span className="pt-2 text-sm text-muted">{t.availability.closed}</span>}
                {ranges.map((range, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-2" dir="ltr">
                    <Input
                      type="time"
                      required
                      className="w-32"
                      aria-label={t.availability.from}
                      value={range.start}
                      onChange={(e) => update(weekday, ranges.map((r, j) => (j === i ? { ...r, start: e.target.value } : r)))}
                    />
                    <span aria-hidden>–</span>
                    <Input
                      type="time"
                      required
                      className="w-32"
                      aria-label={t.availability.to}
                      value={range.end}
                      onChange={(e) => update(weekday, ranges.map((r, j) => (j === i ? { ...r, end: e.target.value } : r)))}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={t.common.delete}
                      onClick={() => update(weekday, ranges.filter((_, j) => j !== i))}
                    >
                      ✕
                    </Button>
                  </div>
                ))}
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  const last = ranges.at(-1);
                  update(weekday, [...ranges, last ? { start: last.end, end: last.end < "20:00" ? "20:00" : "23:00" } : { start: "09:00", end: "17:00" }]);
                }}
              >
                + {t.availability.addRange}
              </Button>
            </li>
          );
        })}
      </ul>
      <div>
        <SubmitButton>{t.availability.saveHours}</SubmitButton>
      </div>
    </form>
  );
}

export function ExceptionForm({ locale, t }: { locale: Locale; t: T }) {
  const [state, action] = useActionState(addException, undefined);
  const [closed, setClosed] = useState(true);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      {state?.error && <Alert tone="danger">{state.error}</Alert>}
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t.availability.date}>
          <Input type="date" name="date" required className="w-44" dir="ltr" />
        </Field>
        <label className="flex h-10 items-center gap-2 text-sm">
          <input type="checkbox" name="isClosed" checked={closed} onChange={(e) => setClosed(e.target.checked)} className="accent-brand" />
          {t.availability.closedAllDay}
        </label>
        {!closed && (
          <>
            <Field label={t.availability.from}>
              <Input type="time" name="start" required defaultValue="09:00" className="w-32" dir="ltr" />
            </Field>
            <Field label={t.availability.to}>
              <Input type="time" name="end" required defaultValue="13:00" className="w-32" dir="ltr" />
            </Field>
          </>
        )}
        <Field label={`${t.availability.note} (${t.common.optional})`} className="min-w-40 flex-1">
          <Input name="note" maxLength={200} />
        </Field>
        <SubmitButton>{t.availability.addException}</SubmitButton>
      </div>
    </form>
  );
}
