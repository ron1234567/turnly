import { DateTime } from "luxon";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { computeSlots, type DaySlots, type Interval } from "./slots";

type Tx = Prisma.TransactionClient;

export type BookingErrorCode =
  | "NOT_FOUND"
  | "SLOT_UNAVAILABLE"
  | "FORBIDDEN"
  | "TOO_LATE_TO_CANCEL"
  | "INVALID_STATE";

export class BookingError extends Error {
  constructor(public code: BookingErrorCode) {
    super(code);
  }
}

/** Statuses that occupy time on the professional's calendar. */
const BLOCKING_STATUSES = ["CONFIRMED", "COMPLETED", "NO_SHOW"] as const;

async function loadBusy(
  tx: Tx,
  professionalId: string,
  from: Date,
  to: Date,
  now: Date,
  excludeBookingId?: string,
): Promise<Interval[]> {
  // Widen the lower bound so a booking that ends just before `from` still contributes its buffer.
  const bookings = await tx.booking.findMany({
    where: {
      professionalId,
      id: excludeBookingId ? { not: excludeBookingId } : undefined,
      startAt: { lt: to },
      endAt: { gt: new Date(from.getTime() - 24 * 3600_000) },
      OR: [
        { status: { in: [...BLOCKING_STATUSES] } },
        { status: "PENDING_PAYMENT", holdExpiresAt: { gt: now } },
      ],
    },
    select: { startAt: true, endAt: true, bufferMin: true },
  });
  return bookings.map((b) => ({
    start: b.startAt,
    end: new Date(b.endAt.getTime() + b.bufferMin * 60_000),
  }));
}

async function slotsFor(
  tx: Tx,
  serviceId: string,
  fromDate: string | null,
  days: number,
  now: Date,
  excludeBookingId?: string,
) {
  const service = await tx.service.findUnique({
    where: { id: serviceId },
    include: {
      professional: { include: { availabilityRules: true, availabilityExceptions: true } },
    },
  });
  if (!service || !service.active || !service.professional.isPublished) {
    throw new BookingError("NOT_FOUND");
  }
  const pro = service.professional;
  const zone = pro.timezone;
  const start = fromDate
    ? DateTime.fromISO(fromDate, { zone })
    : DateTime.fromJSDate(now, { zone }).startOf("day");
  const end = start.plus({ days });
  const busy = await loadBusy(tx, pro.id, start.toJSDate(), end.toJSDate(), now, excludeBookingId);

  const result = computeSlots({
    timezone: zone,
    rules: pro.availabilityRules,
    exceptions: pro.availabilityExceptions,
    busy,
    durationMin: service.durationMin,
    bufferMin: service.bufferMin,
    fromDate: start.toISODate()!,
    days,
    now,
    minNoticeMinutes: pro.minNoticeMinutes,
    bookingWindowDays: pro.bookingWindowDays,
  });
  return { service, pro, days: result };
}

/** Public: available start times (UTC ISO strings) for a service, grouped by the pro's local date. */
export async function getAvailableSlots(
  serviceId: string,
  fromDate: string | null,
  days: number,
  opts: { now?: Date; excludeBookingId?: string } = {},
): Promise<DaySlots[]> {
  const { days: result } = await slotsFor(
    db,
    serviceId,
    fromDate,
    days,
    opts.now ?? new Date(),
    opts.excludeBookingId,
  );
  return result;
}

export type CreateBookingInput = {
  clientId: string;
  serviceId: string;
  startAt: string;
  notes?: string;
  /** Booking being moved to the new time; it is cancelled in the same transaction. */
  rescheduleOf?: string;
  now?: Date;
};

/**
 * Creates a booking after re-checking availability inside a transaction, so two clients
 * can't take the same slot.
 */
export async function createBooking(input: CreateBookingInput) {
  const now = input.now ?? new Date();
  const requested = new Date(input.startAt);
  if (Number.isNaN(requested.getTime())) throw new BookingError("SLOT_UNAVAILABLE");
  const startIso = requested.toISOString();

  return db.$transaction(async (tx) => {
    let previous = null;
    if (input.rescheduleOf) {
      previous = await tx.booking.findUnique({
        where: { id: input.rescheduleOf },
        include: { professional: true },
      });
      if (!previous || previous.clientId !== input.clientId) throw new BookingError("NOT_FOUND");
      if (previous.status !== "CONFIRMED") throw new BookingError("INVALID_STATE");
      if (!clientMayCancel(previous.startAt, previous.professional.cancellationPolicyHours, now)) {
        throw new BookingError("TOO_LATE_TO_CANCEL");
      }
    }

    const service = await tx.service.findUnique({
      where: { id: input.serviceId },
      include: { professional: true },
    });
    if (!service) throw new BookingError("NOT_FOUND");
    if (service.professional.userId === input.clientId) throw new BookingError("FORBIDDEN");

    const localDate = DateTime.fromJSDate(requested, { zone: service.professional.timezone }).toISODate();
    const { days } = await slotsFor(tx, input.serviceId, localDate, 1, now, input.rescheduleOf);
    if (!days[0]?.slots.includes(startIso)) throw new BookingError("SLOT_UNAVAILABLE");

    const booking = await tx.booking.create({
      data: {
        professionalId: service.professionalId,
        clientId: input.clientId,
        serviceId: service.id,
        startAt: requested,
        endAt: new Date(requested.getTime() + service.durationMin * 60_000),
        bufferMin: service.bufferMin,
        status: "CONFIRMED",
        notes: input.notes?.slice(0, 1000) ?? "",
        priceCents: service.priceCents,
        currency: service.currency,
      },
    });

    if (previous) {
      await tx.booking.update({
        where: { id: previous.id },
        data: { status: "CANCELLED", cancelledAt: now, cancelledBy: "CLIENT", rescheduledToId: booking.id },
      });
    }
    return { booking, previousId: previous?.id ?? null };
  });
}

export function clientMayCancel(startAt: Date, policyHours: number, now: Date) {
  return startAt.getTime() - now.getTime() >= policyHours * 3600_000;
}

export type Actor = { userId: string; role: "CLIENT" | "PRO" | "ADMIN" };

export async function cancelBooking(bookingId: string, actor: Actor, now = new Date()) {
  const booking = await db.booking.findUnique({
    where: { id: bookingId },
    include: { professional: true },
  });
  if (!booking) throw new BookingError("NOT_FOUND");
  if (booking.status !== "CONFIRMED" && booking.status !== "PENDING_PAYMENT") {
    throw new BookingError("INVALID_STATE");
  }

  const isPro = booking.professional.userId === actor.userId;
  const isClient = booking.clientId === actor.userId;
  let cancelledBy: Actor["role"];
  if (actor.role === "ADMIN") cancelledBy = "ADMIN";
  else if (isPro) cancelledBy = "PRO";
  else if (isClient) {
    if (!clientMayCancel(booking.startAt, booking.professional.cancellationPolicyHours, now)) {
      throw new BookingError("TOO_LATE_TO_CANCEL");
    }
    cancelledBy = "CLIENT";
  } else throw new BookingError("FORBIDDEN");

  return db.booking.update({
    where: { id: bookingId },
    data: { status: "CANCELLED", cancelledAt: now, cancelledBy },
  });
}

/** The professional records what happened after the appointment started. */
export async function setBookingOutcome(
  bookingId: string,
  proUserId: string,
  outcome: "COMPLETED" | "NO_SHOW",
  now = new Date(),
) {
  const booking = await db.booking.findUnique({
    where: { id: bookingId },
    include: { professional: true },
  });
  if (!booking) throw new BookingError("NOT_FOUND");
  if (booking.professional.userId !== proUserId) throw new BookingError("FORBIDDEN");
  if (booking.status !== "CONFIRMED" && booking.status !== "COMPLETED" && booking.status !== "NO_SHOW") {
    throw new BookingError("INVALID_STATE");
  }
  if (booking.startAt > now) throw new BookingError("INVALID_STATE");
  return db.booking.update({ where: { id: bookingId }, data: { status: outcome } });
}
