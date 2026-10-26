import { TabNav } from "@/components/tab-nav";
import { getI18n } from "@/i18n/server";

export default async function AccountLayout({ children }: LayoutProps<"/[locale]/account">) {
  const { locale, t } = await getI18n();
  const base = `/${locale}/account`;
  return (
    <div className="mx-auto max-w-3xl">
      <TabNav
        items={[
          { href: `${base}/bookings`, label: t.account.nav.bookings },
          { href: `${base}/settings`, label: t.account.nav.settings },
        ]}
      />
      {children}
    </div>
  );
}
