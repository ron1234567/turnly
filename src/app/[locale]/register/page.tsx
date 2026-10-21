import Link from "next/link";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/auth-forms";
import { Card } from "@/components/ui";
import { getCurrentUser, safeNext } from "@/lib/auth/dal";
import { getI18n } from "@/i18n/server";

export default async function RegisterPage({ searchParams }: PageProps<"/[locale]/register">) {
  const { locale, t } = await getI18n();
  const { next, role } = await searchParams;
  const nextPath = safeNext(next, "");
  if (await getCurrentUser()) redirect(nextPath || `/${locale}`);

  return (
    <div className="mx-auto max-w-md">
      <Card className="p-6 sm:p-8">
        <h1 className="mb-6 text-2xl font-bold">{t.auth.registerTitle}</h1>
        <RegisterForm
          locale={locale}
          t={t.auth}
          next={nextPath || undefined}
          defaultRole={role === "pro" ? "PRO" : "CLIENT"}
        />
        <p className="mt-6 text-center text-sm text-muted">
          {t.auth.haveAccount}{" "}
          <Link
            href={`/${locale}/login${nextPath ? `?next=${encodeURIComponent(nextPath)}` : ""}`}
            className="font-medium text-brand hover:underline"
          >
            {t.nav.login}
          </Link>
        </p>
      </Card>
    </div>
  );
}
