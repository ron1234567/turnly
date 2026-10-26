import { db } from "@/lib/db";
import { format, isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { formatDateTime } from "@/lib/format";
import type { NotificationType } from "@/generated/prisma/client";
import { sendEmail } from "./email";

type Recipient = { email: string; name: string; locale: string };

async function loadBooking(bookingId: string) {
  return db.booking.findUniqueOrThrow({
    where: { id: bookingId },
    include: { client: true, service: true, professional: { include: { user: true } } },
  });
}

/** Sends one email and records it, without ever failing the caller's request. */
async function deliver(bookingId: string, type: NotificationType, to: Recipient, subject: string, text: string) {
  let error: string | null = null;
  try {
    await sendEmail({ to: to.email, subject, text });
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
    console.error(`[notify] ${type} email to ${to.email} failed:`, error);
  }
  await db.notification.create({
    data: {
      bookingId,
      channel: "EMAIL",
      type,
      recipient: to.email,
      scheduledFor: new Date(),
      sentAt: error ? null : new Date(),
      error,
    },
  });
}

function strings(recipient: Recipient) {
  const locale = isLocale(recipient.locale) ? recipient.locale : "en";
  return { locale, t: getDictionary(locale) };
}

function manageUrl(locale: string, forPro: boolean) {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  return `${base}/${locale}/${forPro ? "pro" : "account/bookings"}`;
}

export async function notifyBookingConfirmed(bookingId: string) {
  const b = await loadBooking(bookingId);
  const pro = b.professional;

  {
    const { locale, t } = strings(b.client);
    const when = formatDateTime(b.startAt, pro.timezone, locale);
    const vars = { name: b.client.name, service: b.service.name, pro: pro.displayName, when };
    const lines = [format(t.email.confirmedClient, vars)];
    if (pro.address || pro.city) lines.push(format(t.email.address, { address: [pro.address, pro.city].filter(Boolean).join(", ") }));
    lines.push(format(t.email.manage, { url: manageUrl(locale, false) }));
    await deliver(b.id, "CONFIRMATION", b.client, format(t.email.confirmedSubject, vars), lines.join("\n\n"));
  }
  {
    const { locale, t } = strings(pro.user);
    const when = formatDateTime(b.startAt, pro.timezone, locale);
    const vars = { name: pro.user.name, client: b.client.name, service: b.service.name, when };
    const lines = [format(t.email.newBookingPro, vars)];
    if (b.notes) lines.push(`${t.dashboard.clientNotes}: ${b.notes}`);
    lines.push(format(t.email.manage, { url: manageUrl(locale, true) }));
    await deliver(b.id, "CONFIRMATION", pro.user, format(t.email.newBookingSubject, vars), lines.join("\n\n"));
  }
}

/** Emails both sides, except `skipUserId` (whoever caused it, e.g. a pro closing their profile) and deleted accounts. */
export async function notifyBookingCancelled(bookingId: string, opts: { skipUserId?: string } = {}) {
  const b = await loadBooking(bookingId);
  const recipients = [b.client, b.professional.user].filter((r) => r.id !== opts.skipUserId && !r.deletedAt);
  for (const recipient of recipients) {
    const { locale, t } = strings(recipient);
    const when = formatDateTime(b.startAt, b.professional.timezone, locale);
    const vars = { name: recipient.name, service: b.service.name, when };
    await deliver(b.id, "CANCELLATION", recipient, format(t.email.cancelledSubject, vars), format(t.email.cancelledBody, vars));
  }
}
