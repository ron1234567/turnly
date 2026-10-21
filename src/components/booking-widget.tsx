"use client";

import { useActionState, useState, useTransition } from "react";
import { bookSlot, fetchSlots } from "@/app/actions/booking";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { formatDate, formatDateTime, formatTime } from "@/lib/format";
import type { DaySlots } from "@/lib/scheduling/slots";
import { SubmitButton } from "./submit-button";
import { Alert, Button, ButtonLink, Card, Field, Textarea } from "./ui";

const RANGE_DAYS = 14;

type Props = {
  locale: Locale;
  t: Pick<Dictionary, "booking" | "common">;
  serviceId: string;
  timezone: string;
  initialDays: DaySlots[];
  firstDate: string;
  isLoggedIn: boolean;
  loginHref: string;
  rescheduleOf?: string;
};

function addDays(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function BookingWidget(props: Props) {
  const { locale, t, serviceId, timezone, isLoggedIn, loginHref, rescheduleOf } = props;
  const [rangeStart, setRangeStart] = useState(props.firstDate);
  const [days, setDays] = useState(props.initialDays);
  const [selectedDate, setSelectedDate] = useState(
    () => props.initialDays.find((d) => d.slots.length > 0)?.date ?? props.firstDate,
  );
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [loading, startLoading] = useTransition();
  const [state, action] = useActionState(bookSlot, undefined);

  function loadRange(start: string) {
    startLoading(async () => {
      const next = await fetchSlots(serviceId, start, RANGE_DAYS, rescheduleOf);
      setRangeStart(start);
      setDays(next);
      setSelectedSlot(null);
      setSelectedDate(next.find((d) => d.slots.length > 0)?.date ?? start);
    });
  }

  const day = days.find((d) => d.date === selectedDate);
  const anyFree = days.some((d) => d.slots.length > 0);
  // Dates are local to the professional; format them at noon UTC so the weekday is stable.
  const dateLabel = (date: string) => formatDate(`${date}T12:00:00Z`, "UTC", locale);

  return (
    <div className="flex flex-col gap-6">
      <section aria-busy={loading}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-semibold">{t.booking.chooseDate}</h2>
          <div className="flex gap-1">
            <Button
              variant="ghost"
              size="sm"
              disabled={loading || rangeStart <= props.firstDate}
              onClick={() => loadRange(addDays(rangeStart, -RANGE_DAYS))}
              aria-label={t.booking.prevDays}
            >
              <span aria-hidden className="rtl:rotate-180">‹</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={loading}
              onClick={() => loadRange(addDays(rangeStart, RANGE_DAYS))}
              aria-label={t.booking.nextDays}
            >
              <span aria-hidden className="rtl:rotate-180">›</span>
            </Button>
          </div>
        </div>
        <div className={`grid grid-cols-4 gap-2 sm:grid-cols-7 ${loading ? "opacity-50" : ""}`}>
          {days.map((d) => {
            const free = d.slots.length > 0;
            const active = d.date === selectedDate;
            return (
              <button
                key={d.date}
                type="button"
                disabled={!free}
                onClick={() => {
                  setSelectedDate(d.date);
                  setSelectedSlot(null);
                }}
                aria-pressed={active}
                className={`rounded-xl border px-2 py-2 text-center text-sm transition ${
                  active
                    ? "border-brand bg-brand text-white"
                    : free
                      ? "border-line bg-surface hover:border-brand/60"
                      : "cursor-not-allowed border-transparent bg-subtle text-muted/60"
                }`}
              >
                <span className="block font-medium">{dateLabel(d.date)}</span>
                <span className={`block text-xs ${active ? "text-white/80" : "text-muted"}`}>{d.slots.length || "—"}</span>
              </button>
            );
          })}
        </div>
        {!anyFree && !loading && <p className="mt-3 text-sm text-muted">{t.booking.noSlotsRange}</p>}
      </section>

      <section>
        <h2 className="mb-3 font-semibold">{t.booking.chooseTime}</h2>
        {day && day.slots.length > 0 ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6" dir="ltr">
            {day.slots.map((slot) => (
              <button
                key={slot}
                type="button"
                onClick={() => setSelectedSlot(slot)}
                aria-pressed={slot === selectedSlot}
                className={`rounded-lg border py-2 text-sm font-medium transition ${
                  slot === selectedSlot ? "border-brand bg-brand text-white" : "border-line bg-surface hover:border-brand/60"
                }`}
              >
                {formatTime(slot, timezone, locale)}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted">{t.booking.noSlots}</p>
        )}
        <p className="mt-3 text-xs text-muted">{t.booking.timezoneNote.replace("{tz}", timezone)}</p>
      </section>

      {selectedSlot && (
        <Card className="border-brand/40">
          <h2 className="font-semibold">{t.booking.summary}</h2>
          <p className="mt-1 text-lg">{formatDateTime(selectedSlot, timezone, locale)}</p>
          {isLoggedIn ? (
            <form action={action} className="mt-4 flex flex-col gap-4">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="serviceId" value={serviceId} />
              <input type="hidden" name="startAt" value={selectedSlot} />
              {rescheduleOf && <input type="hidden" name="rescheduleOf" value={rescheduleOf} />}
              {state?.error && <Alert tone="danger">{state.error}</Alert>}
              <Field label={`${t.booking.notesLabel} (${t.common.optional})`}>
                <Textarea name="notes" maxLength={1000} placeholder={t.booking.notesPlaceholder} />
              </Field>
              <SubmitButton size="lg">{t.booking.confirm}</SubmitButton>
            </form>
          ) : (
            <ButtonLink href={loginHref} size="lg" className="mt-4 w-full">
              {t.booking.loginToBook}
            </ButtonLink>
          )}
        </Card>
      )}
    </div>
  );
}
