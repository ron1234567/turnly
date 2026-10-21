import Link from "next/link";
import { Suspense } from "react";
import { logout } from "@/app/actions/auth";
import { getCurrentUser } from "@/lib/auth/dal";
import { getI18n } from "@/i18n/server";
import { LanguageSwitcher } from "./language-switcher";
import { buttonClass } from "./ui";

export async function SiteHeader() {
  const { locale, t } = await getI18n();
  const user = await getCurrentUser();
  const navLink = "rounded-lg px-2.5 py-1.5 text-sm text-muted hover:bg-subtle hover:text-ink";

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4">
        <Link href={`/${locale}`} className="me-auto flex items-center gap-2 text-lg font-bold text-ink">
          <span aria-hidden className="grid size-8 place-items-center rounded-lg bg-brand text-white">T</span>
          {t.common.appName}
        </Link>

        <nav className="flex flex-wrap items-center justify-end gap-1">
          <Link href={`/${locale}`} className={`${navLink} hidden sm:inline-flex`}>
            {t.nav.findPro}
          </Link>
          {user && user.role === "CLIENT" && (
            <Link href={`/${locale}/account/bookings`} className={navLink}>
              {t.nav.myBookings}
            </Link>
          )}
          {user && user.role === "PRO" && (
            <Link href={`/${locale}/pro`} className={navLink}>
              {t.nav.proDashboard}
            </Link>
          )}
          {user && user.role === "ADMIN" && (
            <Link href={`/${locale}/admin`} className={navLink}>
              {t.nav.admin}
            </Link>
          )}
          <Suspense>
            <LanguageSwitcher locale={locale} label={t.nav.language} />
          </Suspense>
          {user ? (
            <form action={logout}>
              <input type="hidden" name="locale" value={locale} />
              <button className={navLink}>{t.nav.logout}</button>
            </form>
          ) : (
            <>
              <Link href={`/${locale}/login`} className={navLink}>
                {t.nav.login}
              </Link>
              <Link href={`/${locale}/register`} className={buttonClass({ size: "sm" })}>
                {t.nav.register}
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
