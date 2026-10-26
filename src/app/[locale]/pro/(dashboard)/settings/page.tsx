import { closeProProfileAction } from "@/app/actions/account";
import { DangerZone } from "@/components/danger-zone";
import { ProfileForm } from "@/components/pro/profile-form";
import { Card, PageHeader } from "@/components/ui";
import { format } from "@/i18n/config";
import { getI18n } from "@/i18n/server";
import { countUpcoming } from "@/lib/account";
import { requirePro } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { categoryName } from "@/lib/format";
import { listCategories } from "@/lib/queries";

export default async function SettingsPage() {
  const { locale, t } = await getI18n();
  const user = await requirePro(locale);
  const [pro, categories, upcoming] = await Promise.all([
    db.professionalProfile.findUniqueOrThrow({ where: { id: user.professional.id } }),
    listCategories(),
    countUpcoming({ professionalId: user.professional.id }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t.settings.title} />
      <Card className="p-6">
        <h2 className="mb-4 text-lg font-semibold">{t.settings.profile}</h2>
        <ProfileForm
          locale={locale}
          t={{ profile: t.profile, settings: t.settings, common: t.common, onboarding: t.onboarding }}
          categories={categories.map((c) => ({ id: c.id, name: categoryName(c, locale) }))}
          timezones={Intl.supportedValuesOf("timeZone")}
          initial={{
            displayName: pro.displayName,
            slug: pro.slug,
            categoryId: pro.categoryId,
            city: pro.city,
            address: pro.address,
            timezone: pro.timezone,
            bio: pro.bio,
            cancellationPolicyHours: pro.cancellationPolicyHours,
            minNoticeMinutes: pro.minNoticeMinutes,
            bookingWindowDays: pro.bookingWindowDays,
          }}
        />
      </Card>

      <DangerZone
        locale={locale}
        action={closeProProfileAction}
        title={t.danger.closeProTitle}
        text={t.danger.closeProText}
        consequence={upcoming > 0 ? format(t.danger.upcomingCancelled, { count: upcoming }) : undefined}
        confirmLabel={t.danger.closeProConfirm}
        passwordLabel={t.danger.passwordLabel}
        understandLabel={t.danger.understand}
      />
    </div>
  );
}
