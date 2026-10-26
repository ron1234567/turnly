"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { localeFrom, type Locale } from "@/i18n/config";

async function requireAdminUser(locale: Locale) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") redirect(`/${locale}`);
  return user;
}

const categorySchema = z.object({
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(40),
  nameEn: z.string().trim().min(2).max(60),
  nameHe: z.string().trim().min(2).max(60),
  icon: z.string().trim().max(8),
});

export async function addCategory(formData: FormData) {
  const locale = localeFrom(formData);
  await requireAdminUser(locale);
  const parsed = categorySchema.safeParse(Object.fromEntries(formData));
  if (parsed.success) {
    const sortOrder = (await db.category.count()) + 1;
    await db.category.upsert({
      where: { slug: parsed.data.slug },
      create: { ...parsed.data, sortOrder },
      update: parsed.data,
    });
  }
  revalidatePath(`/${locale}`, "layout");
}

export async function setProPublished(formData: FormData) {
  const locale = localeFrom(formData);
  await requireAdminUser(locale);
  // Closed profiles stay unpublished; only their owner can reopen them.
  await db.professionalProfile.updateMany({
    where: { id: String(formData.get("id")), closedAt: null },
    data: { isPublished: formData.get("publish") === "1" },
  });
  revalidatePath(`/${locale}`, "layout");
}
