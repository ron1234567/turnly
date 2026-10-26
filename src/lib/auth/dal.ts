import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/db";
import type { Locale } from "@/i18n/config";
import { readSessionUserId } from "./session";

/** Data access layer: the only place that turns a session cookie into a user. */
export const getCurrentUser = cache(async () => {
  const userId = await readSessionUserId();
  if (!userId) return null;
  // A deleted account's session is dead even if its cookie is still valid.
  const user = await db.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      locale: true,
      professional: {
        select: { id: true, slug: true, displayName: true, isPublished: true, timezone: true, closedAt: true },
      },
    },
  });
  if (!user) return null;
  // A closed professional profile is not a professional side (it can be reopened via onboarding).
  const { professional, ...rest } = user;
  return { ...rest, professional: professional && !professional.closedAt ? professional : null };
});

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

export async function requireUser(locale: Locale, next?: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  return user;
}

/**
 * A client or professional account (not admin). One login has a client side and,
 * optionally, a professional side: any such account may start pro onboarding.
 */
export async function requireAccount(locale: Locale, next = `/${locale}/pro`) {
  const user = await requireUser(locale, next);
  if (user.role === "ADMIN") redirect(`/${locale}/admin`);
  return user;
}

/** An account with a professional profile; sends others to onboarding ("become a professional"). */
export async function requirePro(locale: Locale) {
  const user = await requireAccount(locale);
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
