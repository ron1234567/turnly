"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { notifyBookingCancelled, notifyBookingConfirmed } from "@/lib/notify/booking";
import {
  BookingError,
  cancelBooking,
  createBooking,
  getAvailableSlots,
  setBookingOutcome,
} from "@/lib/scheduling/book";
import { localeFrom } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";

export async function fetchSlots(serviceId: string, fromDate: string, days: number, rescheduleOf?: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate)) return [];
  let excludeBookingId: string | undefined;
  if (rescheduleOf) {
    // Only the booking's own client may see its time as free.
    const user = await getCurrentUser();
    const own = user && (await db.booking.findFirst({ where: { id: rescheduleOf, clientId: user.id } }));
    excludeBookingId = own ? own.id : undefined;
  }
  try {
    return await getAvailableSlots(serviceId, fromDate, Math.min(Math.max(days, 1), 31), { excludeBookingId });
  } catch (e) {
    if (e instanceof BookingError) return [];
    throw e;
  }
}

export type BookState = { error?: string } | undefined;

export async function bookSlot(_: BookState, formData: FormData): Promise<BookState> {
  const locale = localeFrom(formData);
  const t = getDictionary(locale);
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/login`);

  const rescheduleOf = String(formData.get("rescheduleOf") ?? "") || undefined;
  let bookingId: string;
  let previousId: string | null;
  try {
    const result = await createBooking({
      clientId: user.id,
      serviceId: String(formData.get("serviceId") ?? ""),
      startAt: String(formData.get("startAt") ?? ""),
      notes: String(formData.get("notes") ?? ""),
      rescheduleOf,
    });
    bookingId = result.booking.id;
    previousId = result.previousId;
  } catch (e) {
    if (e instanceof BookingError) return { error: t.booking.errors[e.code] };
    console.error(e);
    return { error: t.common.errorGeneric };
  }

  if (previousId) await notifyBookingCancelled(previousId);
  await notifyBookingConfirmed(bookingId);
  redirect(`/${locale}/account/bookings?booked=${bookingId}`);
}

export async function cancelBookingAction(formData: FormData) {
  const locale = localeFrom(formData);
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/login`);
  const bookingId = String(formData.get("bookingId") ?? "");
  const returnTo = String(formData.get("returnTo") ?? "");

  try {
    await cancelBooking(bookingId, { userId: user.id, role: user.role });
  } catch (e) {
    if (e instanceof BookingError) redirect(`${returnTo || `/${locale}`}?error=${e.code}`);
    throw e;
  }
  await notifyBookingCancelled(bookingId);
  revalidatePath(`/${locale}`, "layout");
  redirect(`${returnTo || `/${locale}`}?cancelled=1`);
}

export async function setOutcomeAction(formData: FormData) {
  const locale = localeFrom(formData);
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/login`);
  const outcome = formData.get("outcome") === "NO_SHOW" ? "NO_SHOW" : "COMPLETED";
  await setBookingOutcome(String(formData.get("bookingId") ?? ""), user.id, outcome);
  revalidatePath(`/${locale}/pro`);
}
