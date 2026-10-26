import Link from "next/link";
import { ProCard } from "@/components/pro-card";
import { Alert, Button, ButtonLink, Card, EmptyState, Input, Select } from "@/components/ui";
import { getI18n } from "@/i18n/server";
import { getCurrentUser } from "@/lib/auth/dal";
import { categoryName } from "@/lib/format";
import { listCategories, searchProfessionals } from "@/lib/queries";

export default async function HomePage({ searchParams }: PageProps<"/[locale]">) {
  const { locale, t } = await getI18n();
  const params = await searchParams;
  const pick = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : "");
  const q = pick("q");
  const category = pick("category");
  const city = pick("city");
  const searching = Boolean(q || category || city);

  const [categories, pros, user] = await Promise.all([
    listCategories(),
    searchProfessionals({ q, category, city }),
    getCurrentUser(),
  ]);
  // Signed-in clients add a professional side to their existing account instead of signing up again.
  const showProCta = !user || (user.role === "CLIENT" && !user.professional);

  return (
    <div className="flex flex-col gap-12">
      {params.accountDeleted && <Alert>{t.danger.accountDeleted}</Alert>}
      <section className="rounded-3xl bg-gradient-to-br from-brand to-brand-strong px-6 py-12 text-white sm:px-12 sm:py-16">
        <h1 className="max-w-2xl text-3xl font-bold tracking-tight sm:text-5xl">{t.home.heroTitle}</h1>
        <p className="mt-4 max-w-xl text-base text-white/85 sm:text-lg">{t.home.heroSubtitle}</p>
        <form className="mt-8 grid gap-2 rounded-2xl bg-surface p-2 shadow-lg sm:grid-cols-[2fr_1.3fr_1fr_auto]" role="search">
          <Input name="q" defaultValue={q} placeholder={t.home.searchPlaceholder} aria-label={t.home.searchPlaceholder} className="border-0" />
          <Select name="category" defaultValue={category} aria-label={t.home.allCategories} className="border-0">
            <option value="">{t.home.allCategories}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {categoryName(c, locale)}
              </option>
            ))}
          </Select>
          <Input name="city" defaultValue={city} placeholder={t.home.cityPlaceholder} aria-label={t.home.cityPlaceholder} className="border-0" />
          <Button type="submit">{t.home.search}</Button>
        </form>
      </section>

      {!searching && (
        <section>
          <h2 className="mb-4 text-xl font-semibold">{t.home.browseCategories}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {categories.map((c) => (
              <Link
                key={c.id}
                href={`/${locale}/c/${c.slug}`}
                className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm font-medium transition hover:border-brand/50 hover:text-brand"
              >
                <span aria-hidden className="text-xl">{c.icon}</span>
                {categoryName(c, locale)}
              </Link>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-4 text-xl font-semibold">{t.home.resultsTitle}</h2>
        {pros.length === 0 ? (
          <EmptyState>{t.home.noResults}</EmptyState>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {pros.map((pro) => (
              <ProCard key={pro.id} pro={pro} locale={locale} t={t} />
            ))}
          </div>
        )}
      </section>

      {showProCta && (
        <Card className="flex flex-wrap items-center justify-between gap-4 p-6 sm:p-8">
          <div>
            <h2 className="text-xl font-semibold">{t.home.forProsTitle}</h2>
            <p className="mt-1 text-muted">{t.home.forProsText}</p>
          </div>
          <ButtonLink href={user ? `/${locale}/pro/onboarding` : `/${locale}/register?role=pro`} variant="secondary">
            {t.home.forProsCta}
          </ButtonLink>
        </Card>
      )}
    </div>
  );
}
