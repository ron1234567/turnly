"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { closeProfessionalProfile, deleteAccount } from "@/lib/account";
import { getCurrentUser } from "@/lib/auth/dal";
import { deleteSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { notifyBookingCancelled } from "@/lib/notify/booking";
import { localeFrom, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";

export type DangerState = { error?: string } | undefined;

/** Both destructive actions need the current password and the "I understand" box. */
async function confirmWithPassword(formData: FormData, locale: Locale) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/login`);
  const t = getDictionary(locale);
  if (formData.get("understand") !== "on") return { user, error: t.danger.mustConfirm };
  const { passwordHash } = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true } });
  const ok = await bcrypt.compare(String(formData.get("password") ?? ""), passwordHash);
  return { user, error: ok ? undefined : t.danger.wrongPassword };
}

export async function closeProProfileAction(_: DangerState, formData: FormData): Promise<DangerState> {
  const locale = localeFrom(formData);
  const { user, error } = await confirmWithPassword(formData, locale);
  if (error) return { error };
  if (!user.professional) redirect(`/${locale}/account/bookings`);

  const cancelled = await closeProfessionalProfile(user.id);
  // The pro did this themselves, so only their clients are emailed.
  for (const id of cancelled) await notifyBookingCancelled(id, { skipUserId: user.id });
  revalidatePath(`/${locale}`, "layout");
  redirect(`/${locale}/account/bookings?profileClosed=1`);
}

export async function deleteAccountAction(_: DangerState, formData: FormData): Promise<DangerState> {
  const locale = localeFrom(formData);
  const { user, error } = await confirmWithPassword(formData, locale);
  if (error) return { error };
  if (user.role === "ADMIN") return { error: getDictionary(locale).danger.adminNote };

  const cancelled = await deleteAccount(user.id);
  // The deleted account is skipped automatically; the other side of each booking is emailed.
  for (const id of cancelled) await notifyBookingCancelled(id);
  await deleteSession();
  revalidatePath(`/${locale}`, "layout");
  redirect(`/${locale}?accountDeleted=1`);
}
