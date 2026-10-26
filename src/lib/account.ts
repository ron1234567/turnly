import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import type { AccountEventType, Prisma, ProfessionalProfile } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient;

/** Bookings that haven't happened yet and would still take place. */
const UPCOMING_STATUSES = ["CONFIRMED", "PENDING_PAYMENT"] as const;

/**
 * Appends to the internal `AccountEvent` history: what the data looked like right before the change.
 * Nothing in the app reads this table; it exists so closed profiles and deleted accounts stay on record.
 */
async function recordEvent(
  tx: Tx,
  userId: string,
  type: AccountEventType,
  snapshot: Record<string, unknown>,
  cancelledBookingIds: string[] = [],
) {
  await tx.accountEvent.create({
    data: { userId, type, snapshot: JSON.stringify(snapshot), cancelledBookingIds: JSON.stringify(cancelledBookingIds) },
  });
}

async function cancelUpcoming(tx: Tx, where: Prisma.BookingWhereInput, cancelledBy: "PRO" | "CLIENT", now: Date) {
  const upcoming = await tx.booking.findMany({
    where: { ...where, status: { in: [...UPCOMING_STATUSES] }, startAt: { gt: now } },
    select: { id: true },
  });
  const ids = upcoming.map((b) => b.id);
  if (ids.length > 0) {
    await tx.booking.updateMany({
      where: { id: { in: ids } },
      data: { status: "CANCELLED", cancelledAt: now, cancelledBy },
    });
  }
  return ids;
}

/** Unpublishes and closes the profile, cancels its upcoming bookings and records it. Past bookings stay. */
async function closeProfile(tx: Tx, profile: ProfessionalProfile, now: Date) {
  const cancelled = await cancelUpcoming(tx, { professionalId: profile.id }, "PRO", now);
  await tx.professionalProfile.update({ where: { id: profile.id }, data: { closedAt: now, isPublished: false } });
  await recordEvent(tx, profile.userId, "PROFILE_CLOSED", { profile }, cancelled);
  return cancelled;
}

export async function countUpcoming(where: Prisma.BookingWhereInput, now = new Date()) {
  return db.booking.count({ where: { ...where, status: { in: [...UPCOMING_STATUSES] }, startAt: { gt: now } } });
}

/**
 * Closes the user's professional side only. Their account, client side and own bookings stay,
 * and they can reopen the profile later through onboarding.
 * Returns the ids of cancelled bookings so the clients can be notified.
 */
export async function closeProfessionalProfile(userId: string, now = new Date()) {
  return db.$transaction(async (tx) => {
    const profile = await tx.professionalProfile.findUnique({ where: { userId } });
    if (!profile || profile.closedAt) return [];
    const cancelled = await closeProfile(tx, profile, now);
    await tx.user.update({ where: { id: userId }, data: { role: "CLIENT" } });
    return cancelled;
  });
}

export type ProfileDetails = Pick<
  ProfessionalProfile,
  "displayName" | "slug" | "categoryId" | "city" | "address" | "timezone" | "bio"
>;

/**
 * Reopens a closed profile with new details, as an unpublished draft that keeps its services and hours.
 * The details it had before are recorded first. Returns false if there is no closed profile to reopen.
 */
export async function reopenProfessionalProfile(userId: string, details: ProfileDetails) {
  return db.$transaction(async (tx) => {
    const profile = await tx.professionalProfile.findUnique({ where: { userId } });
    if (!profile?.closedAt) return false;
    await recordEvent(tx, userId, "PROFILE_REOPENED", { previous: profile });
    await tx.professionalProfile.update({
      where: { id: profile.id },
      data: { ...details, closedAt: null, isPublished: false },
    });
    await tx.user.update({ where: { id: userId }, data: { role: "PRO" } });
    return true;
  });
}

/**
 * Deletes the whole account as far as the app is concerned. Upcoming bookings on both sides are cancelled.
 * The user row is kept but anonymized, so the other side's booking history stays intact and the email
 * is free again; the original details are recorded in `AccountEvent` first.
 * Returns the ids of cancelled bookings so the other side can be notified.
 */
export async function deleteAccount(userId: string, now = new Date()) {
  // Unusable password: nobody knows it, and the email changes anyway.
  const passwordHash = await bcrypt.hash(randomBytes(32).toString("hex"), 10);

  return db.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId }, include: { professional: true } });
    if (!user || user.deletedAt) return [];
    if (user.role === "ADMIN") throw new Error("Admin accounts can't be deleted from the app");

    // Snapshot before anything is changed or wiped (credentials excluded).
    const { passwordHash: _secret, professional: profile, ...userDetails } = user;
    void _secret;
    const notes = await tx.booking.findMany({
      where: { clientId: userId, notes: { not: "" } },
      select: { id: true, notes: true },
    });
    const snapshot = { user: userDetails, profile, bookingNotes: Object.fromEntries(notes.map((b) => [b.id, b.notes])) };

    const cancelled: string[] = [];
    if (profile) {
      if (!profile.closedAt) cancelled.push(...(await closeProfile(tx, profile, now)));
      // Free the page address; keep the display name so clients' history still says who it was.
      await tx.professionalProfile.update({
        where: { id: profile.id },
        data: { slug: `deleted-${profile.id}`, bio: "", address: "" },
      });
    }

    const cancelledAsClient = await cancelUpcoming(tx, { clientId: userId }, "CLIENT", now);
    cancelled.push(...cancelledAsClient);
    await tx.booking.updateMany({ where: { clientId: userId }, data: { notes: "" } });
    await tx.calendarConnection.deleteMany({ where: { userId } });
    await tx.user.update({
      where: { id: userId },
      data: {
        email: `deleted-${userId}@deleted.invalid`,
        name: "Deleted user",
        phone: null,
        passwordHash,
        role: "CLIENT",
        deletedAt: now,
      },
    });
    await recordEvent(tx, userId, "ACCOUNT_DELETED", snapshot, cancelled);
    return cancelled;
  });
}
