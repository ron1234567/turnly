import { DateTime } from "luxon";
import Link from "next/link";
import { cancelBookingAction, setOutcomeAction } from "@/app/actions/booking";
import { setPublished } from "@/app/actions/pro";
import { StatusBadge } from "@/components/status-badge";
import { SubmitButton } from "@/components/submit-button";
import { Alert, ButtonLink, Card, PageHeader, buttonClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { getI18n } from "@/i18n/server";
import { requirePro } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { formatDate, formatTime, weekdayOrder } from "@/lib/format";
import type { BookingErrorCode } from "@/lib/scheduling/book";

type DashboardBooking = Awaited<ReturnType<typeof loadBookings>>[number];

function loadBookings(professionalId: string, from: Date, to: Date) {
  return db.booking.findMany({
    where: { professionalId, startAt: { gte: from, lt: to }, status: { not: "CANCELLED" } },
    include: { client: { select: { name: true, email: true, phone: true, deletedAt: true } }, service: { select: { name: true } } },
    orderBy: { startAt: "asc" },
  });
}

export default async function ProDashboardPage({ searchParams }: PageProps<"/[locale]/pro">) {
  const { locale, t } = await getI18n();
  const user = await requirePro(locale);
  const { week, cancelled, error } = await searchParams;

  const profile = await db.professionalProfile.findUniqueOrThrow({
    where: { id: user.professional.id },
    include: {
      _count: { select: { services: { where: { active: true } }, availabilityRules: true } },
    },
  });
  const zone = profile.timezone;
  const now = DateTime.now().setZone(zone);

  // Week view starts on the locale's first weekday.
  const firstWeekday = weekdayOrder(locale)[0];
  const requested = typeof week === "string" ? DateTime.fromISO(week, { zone }) : now;
  const anchor = (requested.isValid ? requested : now).startOf("day");
  const weekStart = anchor.minus({ days: (anchor.weekday - firstWeekday + 7) % 7 });
  const weekEnd = weekStart.plus({ days: 7 });

  const [today, weekBookings, upcoming] = await Promise.all([
    loadBookings(profile.id, now.startOf("day").toJSDate(), now.endOf("day").toJSDate()),
    loadBookings(profile.id, weekStart.toJSDate(), weekEnd.toJSDate()),
    loadBookings(profile.id, now.toJSDate(), now.plus({ days: 60 }).toJSDate()),
  ]);

  const hasService = profile._count.services > 0;
  const hasHours = profile._count.availabilityRules > 0;
  const base = `/${locale}/pro`;
  const errorText = typeof error === "string" && error in t.booking.errors ? t.booking.errors[error as BookingErrorCode] : null;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={profile.displayName}
        actions={
          profile.isPublished ? (
            <ButtonLink variant="secondary" href={`/${locale}/p/${profile.slug}`}>
              {t.dashboard.viewPublic}
            </ButtonLink>
          ) : null
        }
      />
      {cancelled && <Alert>{t.account.cancelled}</Alert>}
      {errorText && <Alert tone="danger">{errorText}</Alert>}

      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-semibold">{profile.isPublished ? t.dashboard.published : t.dashboard.draft}</p>
          {!profile.isPublished && (
            <ul className="mt-2 flex flex-col gap-1 text-sm">
              <li className={hasService ? "text-success" : "text-muted"}>
                {hasService ? "✓" : "○"}{" "}
                <Link href={`${base}/services`} className="hover:underline">{t.dashboard.needService}</Link>
              </li>
              <li className={hasHours ? "text-success" : "text-muted"}>
                {hasHours ? "✓" : "○"}{" "}
                <Link href={`${base}/availability`} className="hover:underline">{t.dashboard.needHours}</Link>
              </li>
            </ul>
          )}
        </div>
        <form action={setPublished}>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="publish" value={profile.isPublished ? "0" : "1"} />
          <SubmitButton variant={profile.isPublished ? "secondary" : "primary"} disabled={!profile.isPublished && !(hasService && hasHours)}>
            {profile.isPublished ? t.dashboard.unpublish : t.dashboard.publish}
          </SubmitButton>
        </form>
      </Card>

      <section>
        <h2 className="mb-3 text-lg font-semibold">
          {t.dashboard.today} · <span className="font-normal text-muted">{formatDate(now.toJSDate(), zone, locale, true)}</span>
        </h2>
        {today.length === 0 ? (
          <p className="text-muted">{t.dashboard.nothingToday}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {today.map((b) => (
              <BookingRow key={b.id} booking={b} zone={zone} locale={locale} t={t} returnTo={base} />
            ))}
          </ul>
        )}
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">
            {t.dashboard.week} · <span className="font-normal text-muted">{formatDate(weekStart.toJSDate(), zone, locale)} – {formatDate(weekEnd.minus({ days: 1 }).toJSDate(), zone, locale)}</span>
          </h2>
          <div className="flex gap-1">
            <Link className={buttonClass({ variant: "ghost", size: "sm" })} href={`${base}?week=${weekStart.minus({ days: 7 }).toISODate()}`}>
              <span aria-hidden className="rtl:rotate-180">‹</span> {t.dashboard.prevWeek}
            </Link>
            <Link className={buttonClass({ variant: "ghost", size: "sm" })} href={base}>
              {t.dashboard.thisWeek}
            </Link>
            <Link className={buttonClass({ variant: "ghost", size: "sm" })} href={`${base}?week=${weekEnd.toISODate()}`}>
              {t.dashboard.nextWeek} <span aria-hidden className="rtl:rotate-180">›</span>
            </Link>
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-7">
          {Array.from({ length: 7 }, (_, i) => weekStart.plus({ days: i })).map((day) => {
            const items = weekBookings.filter((b) => DateTime.fromJSDate(b.startAt, { zone }).hasSame(day, "day"));
            const isToday = day.hasSame(now, "day");
            return (
              <div key={day.toISODate()} className={`min-h-28 rounded-xl border bg-surface p-2 ${isToday ? "border-brand" : "border-line"}`}>
                <p className={`mb-2 text-xs font-semibold ${isToday ? "text-brand" : "text-muted"}`}>{formatDate(day.toJSDate(), zone, locale)}</p>
                <ul className="flex flex-col gap-1">
                  {items.map((b) => (
                    <li key={b.id} className="rounded-md bg-brand/10 px-2 py-1 text-xs">
                      <span className="font-semibold" dir="ltr">{formatTime(b.startAt, zone, locale)}</span>{" "}
                      <span className="text-muted">{b.client.deletedAt ? t.common.deletedUser : b.client.name}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">{t.dashboard.upcoming}</h2>
        {upcoming.length === 0 ? (
          <p className="text-muted">{t.dashboard.noUpcoming}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {upcoming.map((b) => (
              <BookingRow key={b.id} booking={b} zone={zone} locale={locale} t={t} returnTo={base} showDate />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function BookingRow({
  booking: b,
  zone,
  locale,
  t,
  returnTo,
  showDate,
}: {
  booking: DashboardBooking;
  zone: string;
  locale: Locale;
  t: Dictionary;
  returnTo: string;
  showDate?: boolean;
}) {
  const started = b.startAt <= new Date();
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3">
      <div className="min-w-0">
        <p className="font-semibold">
          {showDate && <span>{formatDate(b.startAt, zone, locale)} · </span>}
          <span dir="ltr">{formatTime(b.startAt, zone, locale)}–{formatTime(b.endAt, zone, locale)}</span>{" "}
          <span className="font-normal text-muted">· {b.service.name}</span>
        </p>
        <p className="text-sm text-muted">
          {b.client.deletedAt ? (
            t.common.deletedUser
          ) : (
            <>
              {b.client.name} · <span dir="ltr">{b.client.phone ?? b.client.email}</span>
            </>
          )}
        </p>
        {b.notes && (
          <p className="mt-1 text-sm">
            <span className="text-muted">{t.dashboard.clientNotes}:</span> {b.notes}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={b.status} t={t.status} />
        {b.status === "CONFIRMED" && !started && (
          <form action={cancelBookingAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="bookingId" value={b.id} />
            <input type="hidden" name="returnTo" value={returnTo} />
            <SubmitButton variant="danger" size="sm">{t.dashboard.cancelBooking}</SubmitButton>
          </form>
        )}
        {started && b.status !== "CANCELLED" && b.status !== "PENDING_PAYMENT" &&
          (["COMPLETED", "NO_SHOW"] as const)
            .filter((outcome) => outcome !== b.status)
            .map((outcome) => (
              <form key={outcome} action={setOutcomeAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="bookingId" value={b.id} />
                <input type="hidden" name="outcome" value={outcome} />
                <SubmitButton variant="secondary" size="sm">
                  {outcome === "COMPLETED" ? t.dashboard.markCompleted : t.dashboard.markNoShow}
                </SubmitButton>
              </form>
            ))}
      </div>
    </li>
  );
}
