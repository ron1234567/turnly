import Link from "next/link";
import { addCategory, setProPublished } from "@/app/actions/admin";
import { SubmitButton } from "@/components/submit-button";
import { Badge, Card, Field, Input, PageHeader } from "@/components/ui";
import { getI18n } from "@/i18n/server";
import { requireAdmin } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { categoryName } from "@/lib/format";
import { listCategories } from "@/lib/queries";

export default async function AdminPage() {
  const { locale, t } = await getI18n();
  await requireAdmin(locale);
  const [categories, pros] = await Promise.all([
    listCategories(),
    db.professionalProfile.findMany({
      include: { category: true, user: { select: { email: true } }, _count: { select: { bookings: true } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t.admin.title} />

      <Card>
        <h2 className="mb-4 text-lg font-semibold">{t.admin.professionals}</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <tbody className="divide-y divide-line">
              {pros.map((p) => (
                <tr key={p.id}>
                  <td className="py-2 pe-3">
                    <Link href={`/${locale}/p/${p.slug}`} className="font-medium text-brand hover:underline">
                      {p.displayName}
                    </Link>
                    <div className="text-xs text-muted" dir="ltr">{p.user.email}</div>
                  </td>
                  <td className="py-2 pe-3 text-muted">{categoryName(p.category, locale)}</td>
                  <td className="py-2 pe-3 text-muted">{p._count.bookings}</td>
                  <td className="py-2 pe-3">
                    <Badge tone={p.isPublished ? "success" : "neutral"}>
                      {p.isPublished ? t.admin.published : t.admin.hidden}
                    </Badge>
                  </td>
                  <td className="py-2 text-end">
                    <form action={setProPublished}>
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="publish" value={p.isPublished ? "0" : "1"} />
                      <SubmitButton variant="secondary" size="sm">
                        {p.isPublished ? t.admin.unpublish : t.admin.publish}
                      </SubmitButton>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <h2 className="mb-4 text-lg font-semibold">{t.admin.categories}</h2>
        <ul className="mb-6 flex flex-wrap gap-2">
          {categories.map((c) => (
            <li key={c.id}>
              <Badge>
                {c.icon} {c.nameEn} / {c.nameHe} <span className="ms-1 opacity-60" dir="ltr">({c.slug})</span>
              </Badge>
            </li>
          ))}
        </ul>
        <form action={addCategory} className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_90px_auto] sm:items-end">
          <input type="hidden" name="locale" value={locale} />
          <Field label={t.admin.slug}>
            <Input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" dir="ltr" />
          </Field>
          <Field label={t.admin.nameEn}>
            <Input name="nameEn" required minLength={2} dir="ltr" />
          </Field>
          <Field label={t.admin.nameHe}>
            <Input name="nameHe" required minLength={2} dir="rtl" />
          </Field>
          <Field label={t.admin.icon}>
            <Input name="icon" maxLength={8} />
          </Field>
          <SubmitButton>{t.admin.addCategory}</SubmitButton>
        </form>
      </Card>
    </div>
  );
}
