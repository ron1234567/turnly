import Link from "next/link";
import { StatusBadge } from "@/components/status-badge";
import { SubmitButton } from "@/components/submit-button";
import { Alert, ButtonLink, Card, EmptyState, PageHeader } from "@/components/ui";
import { cancelBookingAction } from "@/app/actions/booking";
import { format } from "@/i18n/config";
import { getI18n } from "@/i18n/server";
import { requireUser } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { formatDateTime, formatMoney } from "@/lib/format";
import { clientMayCancel, type BookingErrorCode } from "@/lib/scheduling/book";

export default async function MyBookingsPage({ searchParams }: PageProps<"/[locale]/account/bookings">) {
  const { locale, t } = await getI18n();
  const user = await requireUser(locale, `/${locale}/account/bookings`);
  const { booked, cancelled, error, profileClosed } = await searchParams;

  const bookings = await db.booking.findMany({
    where: { clientId: user.id },
    include: { service: true, professional: true },
    orderBy: { startAt: "asc" },
  });
  const now = new Date();
  const upcoming = bookings.filter((b) => b.endAt > now && (b.status === "CONFIRMED" || b.status === "PENDING_PAYMENT"));
  const past = bookings.filter((b) => !upcoming.includes(b)).reverse();
  const returnTo = `/${locale}/account/bookings`;

  const errorText = typeof error === "string" && error in t.booking.errors ? t.booking.errors[error as BookingErrorCode] : null;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t.account.title} />
      <div className="mb-6 flex flex-col gap-3 empty:hidden">
        {booked && <Alert>{t.account.booked}</Alert>}
        {cancelled && <Alert>{t.account.cancelled}</Alert>}
        {profileClosed && <Alert>{t.danger.profileClosed}</Alert>}
        {errorText && <Alert tone="danger">{errorText}</Alert>}
      </div>

      {bookings.length === 0 ? (
        <EmptyState action={<ButtonLink href={`/${locale}`}>{t.account.findCta}</ButtonLink>}>{t.account.none}</EmptyState>
      ) : (
        <div className="flex flex-col gap-8">
          {upcoming.length > 0 && (
            <section>
              <h2 className="mb-3 text-lg font-semibold">{t.account.upcoming}</h2>
              <ul className="flex flex-col gap-3">
                {upcoming.map((b) => {
                  const canChange = clientMayCancel(b.startAt, b.professional.cancellationPolicyHours, now);
                  return (
                    <li key={b.id}>
                      <Card className={b.id === booked ? "border-brand" : undefined}>
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="text-lg font-semibold">{formatDateTime(b.startAt, b.professional.timezone, locale)}</p>
                            <p className="mt-1 text-muted">
                              {b.service.name} ·{" "}
                              <Link href={`/${locale}/p/${b.professional.slug}`} className="text-brand hover:underline">
                                {b.professional.displayName}
                              </Link>
                            </p>
                            {b.professional.address && (
                              <p className="mt-1 text-sm text-muted">
                                {[b.professional.address, b.professional.city].filter(Boolean).join(", ")}
                              </p>
                            )}
                            {b.priceCents > 0 && (
                              <p className="mt-1 text-sm text-muted">{formatMoney(b.priceCents, b.currency, locale)}</p>
                            )}
                          </div>
                          <StatusBadge status={b.status} t={t.status} />
                        </div>
                        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                          {canChange ? (
                            <>
                              <ButtonLink
                                variant="secondary"
                                size="sm"
                                href={`/${locale}/p/${b.professional.slug}/book/${b.serviceId}?reschedule=${b.id}`}
                              >
                                {t.account.reschedule}
                              </ButtonLink>
                              <form action={cancelBookingAction}>
                                <input type="hidden" name="locale" value={locale} />
                                <input type="hidden" name="bookingId" value={b.id} />
                                <input type="hidden" name="returnTo" value={returnTo} />
                                <SubmitButton variant="danger" size="sm">
                                  {t.account.cancel}
                                </SubmitButton>
                              </form>
                              <span className="text-xs text-muted">
                                {format(t.account.cancelPolicy, { hours: b.professional.cancellationPolicyHours })}
                              </span>
                            </>
                          ) : (
                            <span className="text-sm text-muted">{t.account.tooLateToChange}</span>
                          )}
                        </div>
                      </Card>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {past.length > 0 && (
            <section>
              <h2 className="mb-3 text-lg font-semibold">{t.account.past}</h2>
              <ul className="flex flex-col gap-2">
                {past.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-sm">
                    <span>
                      <span className="font-medium">{formatDateTime(b.startAt, b.professional.timezone, locale)}</span>
                      <span className="text-muted"> · {b.service.name} · {b.professional.displayName}</span>
                    </span>
                    <StatusBadge status={b.status} t={t.status} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {!user.professional && user.role === "CLIENT" && (
        <Card className="mt-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-semibold">{t.account.becomeProTitle}</h2>
            <p className="mt-1 text-sm text-muted">{t.account.becomeProText}</p>
          </div>
          <ButtonLink variant="secondary" href={`/${locale}/pro/onboarding`}>
            {t.nav.becomePro}
          </ButtonLink>
        </Card>
      )}
    </div>
  );
}
