import { notFound } from "next/navigation";
import { ProCard } from "@/components/pro-card";
import { EmptyState, PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { categoryName } from "@/lib/format";
import { searchProfessionals } from "@/lib/queries";
import { getI18n } from "@/i18n/server";

export default async function CategoryPage({ params }: PageProps<"/[locale]/c/[category]">) {
  const { locale, t } = await getI18n();
  const { category: slug } = await params;
  const category = await db.category.findUnique({ where: { slug } });
  if (!category) notFound();
  const pros = await searchProfessionals({ category: slug });

  return (
    <>
      <PageHeader title={`${category.icon} ${categoryName(category, locale)}`} />
      {pros.length === 0 ? (
        <EmptyState>{t.home.noResults}</EmptyState>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {pros.map((pro) => (
            <ProCard key={pro.id} pro={pro} locale={locale} t={t} />
          ))}
        </div>
      )}
    </>
  );
}
