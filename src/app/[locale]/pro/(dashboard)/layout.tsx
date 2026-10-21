import { ProNav } from "@/components/pro/pro-nav";
import { getI18n } from "@/i18n/server";
import { requirePro } from "@/lib/auth/dal";

export default async function ProLayout({ children }: LayoutProps<"/[locale]/pro">) {
  const { locale, t } = await getI18n();
  await requirePro(locale);
  const base = `/${locale}/pro`;

  return (
    <>
      <ProNav
        items={[
          { href: base, label: t.dashboard.nav.overview },
          { href: `${base}/services`, label: t.dashboard.nav.services },
          { href: `${base}/availability`, label: t.dashboard.nav.availability },
          { href: `${base}/settings`, label: t.dashboard.nav.settings },
        ]}
      />
      {children}
    </>
  );
}
