import { redirect } from "next/navigation";
import { ProfileForm } from "@/components/pro/profile-form";
import { Card, PageHeader } from "@/components/ui";
import { getI18n } from "@/i18n/server";
import { requireAccount } from "@/lib/auth/dal";
import { categoryName } from "@/lib/format";
import { listCategories } from "@/lib/queries";

export default async function OnboardingPage() {
  const { locale, t } = await getI18n();
  const user = await requireAccount(locale, `/${locale}/pro/onboarding`);
  if (user.professional) redirect(`/${locale}/pro`);
  const categories = await listCategories();

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t.onboarding.title} subtitle={t.onboarding.subtitle} />
      <Card className="p-6">
        <ProfileForm
          locale={locale}
          t={{ profile: t.profile, settings: t.settings, common: t.common, onboarding: t.onboarding }}
          categories={categories.map((c) => ({ id: c.id, name: categoryName(c, locale) }))}
          timezones={Intl.supportedValuesOf("timeZone")}
        />
      </Card>
    </div>
  );
}
