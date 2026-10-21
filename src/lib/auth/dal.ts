import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/db";
import type { Locale } from "@/i18n/config";
import { readSessionUserId } from "./session";

/** Data access layer: the only place that turns a session cookie into a user. */
export const getCurrentUser = cache(async () => {
  const userId = await readSessionUserId();
  if (!userId) return null;
  return db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      locale: true,
      professional: {
        select: { id: true, slug: true, displayName: true, isPublished: true, timezone: true },
      },
    },
  });
});

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

export async function requireUser(locale: Locale, next?: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  return user;
}

/** A user with the PRO role, whether or not they finished onboarding. */
export async function requireProUser(locale: Locale) {
  const user = await requireUser(locale, `/${locale}/pro`);
  if (user.role !== "PRO") redirect(`/${locale}`);
  return user;
}

/** A PRO with a profile; sends them to onboarding otherwise. */
export async function requirePro(locale: Locale) {
  const user = await requireProUser(locale);
  if (!user.professional) redirect(`/${locale}/pro/onboarding`);
  return { ...user, professional: user.professional };
}

export async function requireAdmin(locale: Locale) {
  const user = await requireUser(locale, `/${locale}/admin`);
  if (user.role !== "ADMIN") redirect(`/${locale}`);
  return user;
}

/** Only allow same-site relative redirects after login. */
export function safeNext(next: unknown, fallback: string) {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}
