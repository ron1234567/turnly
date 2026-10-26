import Link from "next/link";
import { Suspense } from "react";
import { logout } from "@/app/actions/auth";
import { getCurrentUser } from "@/lib/auth/dal";
import { getI18n } from "@/i18n/server";
import { LanguageSwitcher } from "./language-switcher";
import { ModeSwitch } from "./mode-switch";
import { buttonClass } from "./ui";

export async function SiteHeader() {
  const { locale, t } = await getI18n();
  const user = await getCurrentUser();
  // A PRO who hasn't finished onboarding still gets the switch; the pro side sends them to onboarding.
  const hasProSide = Boolean(user?.professional) || user?.role === "PRO";
  const navLink = "rounded-lg px-2.5 py-1.5 text-sm text-muted hover:bg-subtle hover:text-ink";

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4">
        <Link href={`/${locale}`} className="me-auto flex items-center gap-2 text-lg font-bold text-ink">
          <span aria-hidden className="grid size-8 place-items-center rounded-lg bg-brand text-white">T</span>
          {/* On the narrowest phones the logo alone leaves room for the header switch. */}
          <span className="max-[359px]:sr-only">{t.common.appName}</span>
        </Link>

        <nav className="flex flex-wrap items-center justify-end gap-1">
          <Link href={`/${locale}`} className={`${navLink} hidden sm:inline-flex`}>
            {t.nav.findPro}
          </Link>
          {/* One login: everyone has a client side; professionals also have a pro side to switch to. */}
          {user && hasProSide ? (
            <ModeSwitch locale={locale} clientLabel={t.nav.clientSide} proLabel={t.nav.proSide} />
          ) : user ? (
            <Link href={`/${locale}/account/bookings`} className={navLink}>
              {t.nav.myBookings}
            </Link>
          ) : null}
          {user && !hasProSide && user.role !== "ADMIN" && (
            <Link href={`/${locale}/pro/onboarding`} className={`${navLink} hidden sm:inline-flex`}>
              {t.nav.becomePro}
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
