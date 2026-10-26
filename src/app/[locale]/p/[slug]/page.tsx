import { notFound } from "next/navigation";
import { Avatar } from "@/components/pro-card";
import { Alert, Badge, ButtonLink, Card, EmptyState } from "@/components/ui";
import { getI18n } from "@/i18n/server";
import { getCurrentUser } from "@/lib/auth/dal";
import { categoryName, formatMoney, minutesToHHMM, weekdayOrder } from "@/lib/format";
import { getPublishedPro } from "@/lib/queries";

export async function generateMetadata({ params }: PageProps<"/[locale]/p/[slug]">) {
  const pro = await getPublishedPro((await params).slug);
  return pro ? { title: pro.displayName, description: pro.bio.slice(0, 160) } : {};
}

export default async function ProPage({ params }: PageProps<"/[locale]/p/[slug]">) {
  const { locale, t } = await getI18n();
  const { slug } = await params;
  const pro = await getPublishedPro(slug);
  if (!pro) notFound();
  // Professionals can book other professionals, but not themselves.
  const isOwner = (await getCurrentUser())?.professional?.id === pro.id;

  const hoursByDay = weekdayOrder(locale).map((weekday) => ({
    weekday,
    ranges: pro.availabilityRules
      .filter((r) => r.weekday === weekday)
      .sort((a, b) => a.startMinute - b.startMinute),
  }));

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="flex flex-col gap-6">
        {isOwner && <Alert tone="info">{t.pro.ownPage}</Alert>}
        <Card className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
          <Avatar name={pro.displayName} size="lg" />
          <div>
            <h1 className="text-2xl font-bold sm:text-3xl">{pro.displayName}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
              <Badge tone="brand">
                {pro.category.icon} {categoryName(pro.category, locale)}
              </Badge>
              {pro.city && <span>{pro.city}</span>}
            </div>
          </div>
        </Card>

        <section>
          <h2 className="mb-3 text-lg font-semibold">{t.pro.services}</h2>
          {pro.services.length === 0 ? (
            <EmptyState>{t.pro.noServices}</EmptyState>
          ) : (
            <ul className="flex flex-col gap-3">
              {pro.services.map((service) => (
                <li key={service.id}>
                  <Card className="flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0">
                      <h3 className="font-semibold">{service.name}</h3>
                      {service.description && <p className="mt-1 text-sm text-muted">{service.description}</p>}
                      <p className="mt-2 text-sm text-muted">
                        {service.durationMin} {t.common.min} ·{" "}
                        <span className="font-medium text-ink">
                          {service.priceCents > 0 ? formatMoney(service.priceCents, service.currency, locale) : t.common.free}
                        </span>
                      </p>
                    </div>
                    {isOwner ? (
                      <ButtonLink variant="secondary" href={`/${locale}/pro/services`}>
                        {t.pro.editServices}
                      </ButtonLink>
                    ) : (
                      <ButtonLink href={`/${locale}/p/${pro.slug}/book/${service.id}`}>{t.pro.book}</ButtonLink>
                    )}
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>

        {pro.bio && (
          <section>
            <h2 className="mb-3 text-lg font-semibold">{t.pro.about}</h2>
            <Card>
              <p className="whitespace-pre-line text-muted">{pro.bio}</p>
            </Card>
          </section>
        )}
      </div>

      <aside className="flex flex-col gap-4">
        <Card>
          <h2 className="mb-3 font-semibold">{t.availability.title}</h2>
          <dl className="flex flex-col gap-1.5 text-sm">
            {hoursByDay.map(({ weekday, ranges }) => (
              <div key={weekday} className="flex justify-between gap-4">
                <dt className="text-muted">{t.availability.weekdays[weekday]}</dt>
                <dd dir="ltr" className="text-end">
                  {ranges.length === 0
                    ? <span className="text-muted">{t.availability.closed}</span>
                    : ranges.map((r) => `${minutesToHHMM(r.startMinute)}–${minutesToHHMM(r.endMinute)}`).join(", ")}
                </dd>
              </div>
            ))}
          </dl>
        </Card>
        {(pro.address || pro.city) && (
          <Card>
            <h2 className="mb-2 font-semibold">{t.pro.location}</h2>
            <p className="text-sm text-muted">{[pro.address, pro.city].filter(Boolean).join(", ")}</p>
          </Card>
        )}
      </aside>
    </div>
  );
}
