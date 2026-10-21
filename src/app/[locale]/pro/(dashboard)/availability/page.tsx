import { DateTime } from "luxon";
import { deleteException } from "@/app/actions/pro";
import { ExceptionForm, WeeklyHoursEditor } from "@/components/pro/hours-editor";
import { SubmitButton } from "@/components/submit-button";
import { Card, PageHeader } from "@/components/ui";
import { getI18n } from "@/i18n/server";
import { requirePro } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { formatDate, minutesToHHMM, weekdayOrder } from "@/lib/format";

export default async function AvailabilityPage() {
  const { locale, t } = await getI18n();
  const user = await requirePro(locale);
  const pro = await db.professionalProfile.findUniqueOrThrow({
    where: { id: user.professional.id },
    include: {
      availabilityRules: { orderBy: { startMinute: "asc" } },
      availabilityExceptions: { orderBy: { date: "asc" } },
    },
  });

  const initial: Record<number, { start: string; end: string }[]> = {};
  for (const rule of pro.availabilityRules) {
    (initial[rule.weekday] ??= []).push({
      start: minutesToHHMM(rule.startMinute),
      end: rule.endMinute >= 1440 ? "00:00" : minutesToHHMM(rule.endMinute),
    });
  }
  const today = DateTime.now().setZone(pro.timezone).toISODate()!;
  const exceptions = pro.availabilityExceptions.filter((e) => e.date >= today);
  const editorT = { availability: t.availability, common: t.common };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t.availability.title} />
      <Card>
        <h2 className="text-lg font-semibold">{t.availability.weekly}</h2>
        <p className="mb-2 text-sm text-muted">{t.availability.weeklyHint}</p>
        <WeeklyHoursEditor locale={locale} t={editorT} order={weekdayOrder(locale)} initial={initial} />
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">{t.availability.exceptions}</h2>
        <p className="mb-4 text-sm text-muted">{t.availability.exceptionsHint}</p>
        <ExceptionForm locale={locale} t={editorT} />
        <ul className="mt-6 flex flex-col gap-2">
          {exceptions.length === 0 && <li className="text-sm text-muted">{t.availability.noExceptions}</li>}
          {exceptions.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-sm">
              <span>
                <span className="font-medium">{formatDate(`${e.date}T12:00:00Z`, "UTC", locale, true)}</span>
                {" · "}
                {e.isClosed || e.startMinute == null || e.endMinute == null ? (
                  t.availability.closedAllDay
                ) : (
                  <span dir="ltr">{minutesToHHMM(e.startMinute)}–{minutesToHHMM(e.endMinute)}</span>
                )}
                {e.note && <span className="text-muted"> · {e.note}</span>}
              </span>
              <form action={deleteException}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="id" value={e.id} />
                <SubmitButton variant="ghost" size="sm">{t.common.delete}</SubmitButton>
              </form>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
