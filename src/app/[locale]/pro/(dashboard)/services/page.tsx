import { toggleService } from "@/app/actions/pro";
import { ServiceForm } from "@/components/pro/service-form";
import { SubmitButton } from "@/components/submit-button";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { getI18n } from "@/i18n/server";
import { requirePro } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/format";

export default async function ServicesPage() {
  const { locale, t } = await getI18n();
  const user = await requirePro(locale);
  const services = await db.service.findMany({
    where: { professionalId: user.professional.id },
    orderBy: { createdAt: "asc" },
  });
  const formT = { services: t.services, common: t.common };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t.services.title} />
      {services.length === 0 ? (
        <EmptyState>{t.services.none}</EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {services.map((s) => (
            <li key={s.id}>
              <Card className={s.active ? undefined : "opacity-70"}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold">
                      {s.name} {!s.active && <Badge>{t.services.hidden}</Badge>}
                    </p>
                    <p className="text-sm text-muted">
                      {s.durationMin} {t.common.min}
                      {s.bufferMin > 0 && ` (+${s.bufferMin})`} ·{" "}
                      {s.priceCents > 0 ? formatMoney(s.priceCents, s.currency, locale) : t.common.free}
                    </p>
                  </div>
                  <form action={toggleService}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="active" value={s.active ? "0" : "1"} />
                    <SubmitButton variant="secondary" size="sm">
                      {s.active ? t.services.deactivate : t.services.activate}
                    </SubmitButton>
                  </form>
                </div>
                <details className="mt-3 border-t border-line pt-3">
                  <summary className="cursor-pointer text-sm font-medium text-brand">{t.common.edit}</summary>
                  <div className="mt-4">
                    <ServiceForm locale={locale} t={formT} service={s} />
                  </div>
                </details>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Card>
        <h2 className="mb-4 text-lg font-semibold">{t.services.add}</h2>
        <ServiceForm locale={locale} t={formT} />
      </Card>
    </div>
  );
}
