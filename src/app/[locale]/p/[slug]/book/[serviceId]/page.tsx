import { DateTime } from "luxon";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookingWidget } from "@/components/booking-widget";
import { Avatar } from "@/components/pro-card";
import { Alert, Card } from "@/components/ui";
import { format } from "@/i18n/config";
import { getI18n } from "@/i18n/server";
import { getCurrentUser } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/format";
import { getAvailableSlots } from "@/lib/scheduling/book";

export default async function BookPage({ params, searchParams }: PageProps<"/[locale]/p/[slug]/book/[serviceId]">) {
  const { locale, t } = await getI18n();
  const { slug, serviceId } = await params;
  const { reschedule } = await searchParams;

  const service = await db.service.findFirst({
    where: { id: serviceId, active: true, professional: { slug, isPublished: true } },
    include: { professional: true },
  });
  if (!service) notFound();
  const pro = service.professional;

  const user = await getCurrentUser();
  const isOwner = user?.professional?.id === pro.id;
  const rescheduleOf =
    typeof reschedule === "string" && user
      ? (await db.booking.findFirst({ where: { id: reschedule, clientId: user.id, status: "CONFIRMED" } }))?.id
      : undefined;

  const firstDate = DateTime.now().setZone(pro.timezone).toISODate()!;
  const initialDays = await getAvailableSlots(service.id, firstDate, 14, { excludeBookingId: rescheduleOf });
  const here = `/${locale}/p/${slug}/book/${serviceId}${rescheduleOf ? `?reschedule=${rescheduleOf}` : ""}`;

  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/${locale}/p/${slug}`} className="mb-4 inline-flex items-center gap-2 text-sm text-muted hover:text-ink">
        <Avatar name={pro.displayName} />
        <span>
          <span className="block font-semibold text-ink">{pro.displayName}</span>
          {pro.city}
        </span>
      </Link>

      <Card className="mb-6">
        <h1 className="text-2xl font-bold">{format(t.booking.title, { service: service.name })}</h1>
        <p className="mt-1 text-muted">
          {service.durationMin} {t.common.min} ·{" "}
          {service.priceCents > 0 ? formatMoney(service.priceCents, service.currency, locale) : t.common.free}
        </p>
        {service.description && <p className="mt-3 text-sm text-muted">{service.description}</p>}
      </Card>

      {rescheduleOf && (
        <div className="mb-6">
          <Alert tone="info">{t.booking.rescheduling}</Alert>
        </div>
      )}

      {isOwner ? (
        <Alert tone="info">{t.booking.ownService}</Alert>
      ) : (
        <BookingWidget
          locale={locale}
          t={{ booking: t.booking, common: t.common }}
          serviceId={service.id}
          timezone={pro.timezone}
          initialDays={initialDays}
          firstDate={firstDate}
          isLoggedIn={Boolean(user)}
          loginHref={`/${locale}/login?next=${encodeURIComponent(here)}`}
          rescheduleOf={rescheduleOf}
        />
      )}
    </div>
  );
}
