import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { BookingError, cancelBooking, createBooking, getAvailableSlots } from "./book";

const NOW = new Date("2026-10-28T00:00:00Z");
const SLOT = "2026-11-01T07:00:00.000Z"; // Sunday 09:00 Asia/Jerusalem

let serviceId: string;
let proUserId: string;
let clientA: string;
let clientB: string;

beforeAll(async () => {
  const category = await db.category.create({ data: { slug: "test", nameEn: "Test", nameHe: "בדיקה" } });
  const user = (email: string, role: "CLIENT" | "PRO" = "CLIENT") =>
    db.user.create({ data: { email, name: email, passwordHash: "x", role } });

  const pro = await user("pro@test.local", "PRO");
  proUserId = pro.id;
  clientA = (await user("a@test.local")).id;
  clientB = (await user("b@test.local")).id;

  const profile = await db.professionalProfile.create({
    data: {
      userId: pro.id,
      slug: "test-pro",
      displayName: "Test Pro",
      categoryId: category.id,
      isPublished: true,
      minNoticeMinutes: 0,
      availabilityRules: { create: [{ weekday: 7, startMinute: 9 * 60, endMinute: 11 * 60 }] },
    },
  });
  const service = await db.service.create({
    data: { professionalId: profile.id, name: "Consultation", durationMin: 60, priceCents: 10000 },
  });
  serviceId = service.id;
});

describe("booking", () => {
  it("lists the open slots", async () => {
    const [day] = await getAvailableSlots(serviceId, "2026-11-01", 1, { now: NOW });
    expect(day.slots).toContain(SLOT);
  });

  it("books a slot and then refuses a second booking for it", async () => {
    const { booking } = await createBooking({ clientId: clientA, serviceId, startAt: SLOT, now: NOW });
    expect(booking.status).toBe("CONFIRMED");

    await expect(createBooking({ clientId: clientB, serviceId, startAt: SLOT, now: NOW })).rejects.toMatchObject({
      code: "SLOT_UNAVAILABLE",
    });

    const [day] = await getAvailableSlots(serviceId, "2026-11-01", 1, { now: NOW });
    expect(day.slots).not.toContain(SLOT);
  });

  it("lets only one of two simultaneous requests win", async () => {
    const slot = "2026-11-08T07:00:00.000Z";
    const results = await Promise.allSettled([
      createBooking({ clientId: clientA, serviceId, startAt: slot, now: NOW }),
      createBooking({ clientId: clientB, serviceId, startAt: slot, now: NOW }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("rejects times that are not on the slot grid", async () => {
    await expect(
      createBooking({ clientId: clientB, serviceId, startAt: "2026-11-01T07:10:00Z", now: NOW }),
    ).rejects.toBeInstanceOf(BookingError);
  });

  it("does not let a professional book themselves", async () => {
    await expect(
      createBooking({ clientId: proUserId, serviceId, startAt: "2026-11-15T07:00:00Z", now: NOW }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("frees the slot after cancellation and enforces the client cancellation policy", async () => {
    const slot = "2026-11-22T08:00:00.000Z";
    const { booking } = await createBooking({ clientId: clientA, serviceId, startAt: slot, now: NOW });

    const tooLate = new Date(new Date(slot).getTime() - 3600_000);
    await expect(cancelBooking(booking.id, { userId: clientA, role: "CLIENT" }, tooLate)).rejects.toMatchObject({
      code: "TOO_LATE_TO_CANCEL",
    });
    await expect(cancelBooking(booking.id, { userId: clientB, role: "CLIENT" }, NOW)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    await cancelBooking(booking.id, { userId: clientA, role: "CLIENT" }, NOW);
    const [day] = await getAvailableSlots(serviceId, "2026-11-22", 1, { now: NOW });
    expect(day.slots).toContain(slot);
  });

  it("lets a professional book and cancel with another professional as a client", async () => {
    const otherPro = await db.user.create({ data: { email: "pro2@test.local", name: "Other Pro", passwordHash: "x", role: "PRO" } });
    const category = await db.category.findUniqueOrThrow({ where: { slug: "test" } });
    await db.professionalProfile.create({
      data: { userId: otherPro.id, slug: "other-pro", displayName: "Other Pro", categoryId: category.id, isPublished: true },
    });

    const slot = "2026-12-06T07:00:00.000Z";
    const { booking } = await createBooking({ clientId: otherPro.id, serviceId, startAt: slot, now: NOW });
    expect(booking.clientId).toBe(otherPro.id);

    // Their PRO role doesn't give them the professional's rights over someone else's booking.
    const tooLate = new Date(new Date(slot).getTime() - 3600_000);
    await expect(cancelBooking(booking.id, { userId: otherPro.id, role: "PRO" }, tooLate)).rejects.toMatchObject({
      code: "TOO_LATE_TO_CANCEL",
    });
    const cancelled = await cancelBooking(booking.id, { userId: otherPro.id, role: "PRO" }, NOW);
    expect(cancelled.cancelledBy).toBe("CLIENT");
  });

  it("reschedules by moving the booking in one step", async () => {
    const from = "2026-11-29T07:00:00.000Z";
    const to = "2026-11-29T08:00:00.000Z";
    const { booking } = await createBooking({ clientId: clientA, serviceId, startAt: from, now: NOW });
    const { booking: moved, previousId } = await createBooking({
      clientId: clientA,
      serviceId,
      startAt: to,
      rescheduleOf: booking.id,
      now: NOW,
    });
    expect(previousId).toBe(booking.id);
    const old = await db.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(old.status).toBe("CANCELLED");
    expect(old.rescheduledToId).toBe(moved.id);
  });
});
