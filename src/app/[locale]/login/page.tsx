import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth-forms";
import { Card } from "@/components/ui";
import { getCurrentUser, safeNext } from "@/lib/auth/dal";
import { getI18n } from "@/i18n/server";

export default async function LoginPage({ searchParams }: PageProps<"/[locale]/login">) {
  const { locale, t } = await getI18n();
  const { next } = await searchParams;
  const nextPath = safeNext(next, "");
  if (await getCurrentUser()) redirect(nextPath || `/${locale}`);

  return (
    <div className="mx-auto max-w-md">
      <Card className="p-6 sm:p-8">
        <h1 className="mb-6 text-2xl font-bold">{t.auth.loginTitle}</h1>
        <LoginForm locale={locale} t={t.auth} next={nextPath || undefined} />
        <p className="mt-6 text-center text-sm text-muted">
          {t.auth.noAccount}{" "}
          <Link
            href={`/${locale}/register${nextPath ? `?next=${encodeURIComponent(nextPath)}` : ""}`}
            className="font-medium text-brand hover:underline"
          >
            {t.nav.register}
          </Link>
        </p>
      </Card>
    </div>
  );
}
