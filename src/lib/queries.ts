import { db } from "@/lib/db";

export function listCategories() {
  return db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { nameEn: "asc" }] });
}

export type ProSearch = { q?: string; category?: string; city?: string };

export function searchProfessionals({ q, category, city }: ProSearch) {
  const text = q?.trim();
  return db.professionalProfile.findMany({
    where: {
      isPublished: true,
      closedAt: null,
      category: category ? { slug: category } : undefined,
      city: city?.trim() ? { contains: city.trim() } : undefined,
      OR: text
        ? [
            { displayName: { contains: text } },
            { bio: { contains: text } },
            { services: { some: { active: true, name: { contains: text } } } },
          ]
        : undefined,
    },
    include: {
      category: true,
      services: { where: { active: true }, select: { priceCents: true, currency: true } },
    },
    orderBy: { displayName: "asc" },
    take: 60,
  });
}

export type ProSearchResult = Awaited<ReturnType<typeof searchProfessionals>>[number];

export function getPublishedPro(slug: string) {
  return db.professionalProfile.findFirst({
    where: { slug, isPublished: true, closedAt: null },
    include: {
      category: true,
      services: { where: { active: true }, orderBy: { createdAt: "asc" } },
      availabilityRules: true,
    },
  });
}
