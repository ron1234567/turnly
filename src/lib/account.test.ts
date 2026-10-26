import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { closeProfessionalProfile, deleteAccount, reopenProfessionalProfile } from "./account";

const NOW = new Date("2026-11-10T00:00:00Z");
const PAST = new Date("2026-11-01T07:00:00Z");
const FUTURE = new Date("2026-11-20T07:00:00Z");

let categoryId: string;
let n = 0;

async function makeUser(role: "CLIENT" | "PRO" = "CLIENT") {
  n++;
  return db.user.create({ data: { email: `acct${n}@test.local`, name: `User ${n}`, phone: "050", passwordHash: "x", role } });
}

/** A professional with one service, and a client with one past and one upcoming booking with them. */
async function scenario() {
  const proUser = await makeUser("PRO");
  const client = await makeUser();
  const profile = await db.professionalProfile.create({
    data: { userId: proUser.id, slug: `acct-pro-${n}`, displayName: "Acct Pro", categoryId, isPublished: true, bio: "bio" },
  });
  const service = await db.service.create({ data: { professionalId: profile.id, name: "S", durationMin: 60 } });
  const booking = (startAt: Date) =>
    db.booking.create({
      data: {
        professionalId: profile.id,
        clientId: client.id,
        serviceId: service.id,
        startAt,
        endAt: new Date(startAt.getTime() + 3600_000),
        notes: "private note",
      },
    });
  return { proUser, client, profile, past: await booking(PAST), upcoming: await booking(FUTURE) };
}

/** The internal history for a user, oldest first, with parsed JSON. */
async function events(userId: string) {
  const rows = await db.accountEvent.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
  return rows.map((e) => ({ type: e.type, snapshot: JSON.parse(e.snapshot), cancelled: JSON.parse(e.cancelledBookingIds), raw: e.snapshot }));
}

const status = async (id: string) => (await db.booking.findUniqueOrThrow({ where: { id } })).status;

beforeAll(async () => {
  categoryId = (await db.category.create({ data: { slug: "acct", nameEn: "Acct", nameHe: "חשבון" } })).id;
});

describe("closeProfessionalProfile", () => {
  it("cancels only upcoming bookings, unpublishes, and keeps the account", async () => {
    const s = await scenario();
    const cancelled = await closeProfessionalProfile(s.proUser.id, NOW);

    expect(cancelled).toEqual([s.upcoming.id]);
    expect(await status(s.upcoming.id)).toBe("CANCELLED");
    expect(await status(s.past.id)).toBe("CONFIRMED");
    const profile = await db.professionalProfile.findUniqueOrThrow({ where: { id: s.profile.id } });
    expect(profile.closedAt).toEqual(NOW);
    expect(profile.isPublished).toBe(false);
    const user = await db.user.findUniqueOrThrow({ where: { id: s.proUser.id } });
    expect(user.role).toBe("CLIENT");
    expect(user.deletedAt).toBeNull();

    // Closing twice is a no-op.
    expect(await closeProfessionalProfile(s.proUser.id, NOW)).toEqual([]);

    const history = await events(s.proUser.id);
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      type: "PROFILE_CLOSED",
      snapshot: { profile: { id: s.profile.id, slug: s.profile.slug, bio: "bio", isPublished: true } },
      cancelled: [s.upcoming.id],
    });
  });

  it("records the old details when a closed profile is reopened", async () => {
    const s = await scenario();
    const { slug, categoryId, city, address, timezone, bio } = s.profile;
    const details = { displayName: "New name", slug, categoryId, city, address, timezone, bio };
    expect(await reopenProfessionalProfile(s.proUser.id, details)).toBe(false);

    await closeProfessionalProfile(s.proUser.id, NOW);
    expect(await reopenProfessionalProfile(s.proUser.id, details)).toBe(true);

    const profile = await db.professionalProfile.findUniqueOrThrow({ where: { id: s.profile.id } });
    expect(profile).toMatchObject({ displayName: "New name", closedAt: null, isPublished: false });
    const history = await events(s.proUser.id);
    expect(history.map((e) => e.type)).toEqual(["PROFILE_CLOSED", "PROFILE_REOPENED"]);
    expect(history[1].snapshot.previous).toMatchObject({ displayName: "Acct Pro" });
  });
});

describe("deleteAccount", () => {
  it("anonymizes a client, cancels their upcoming bookings and keeps history for the pro", async () => {
    const s = await scenario();
    const cancelled = await deleteAccount(s.client.id, NOW);

    expect(cancelled).toEqual([s.upcoming.id]);
    expect(await status(s.past.id)).toBe("CONFIRMED");
    const user = await db.user.findUniqueOrThrow({ where: { id: s.client.id } });
    expect(user.deletedAt).toEqual(NOW);
    expect(user.email).toBe(`deleted-${s.client.id}@deleted.invalid`);
    expect(user.phone).toBeNull();
    expect((await db.booking.findUniqueOrThrow({ where: { id: s.past.id } })).notes).toBe("");

    // The email address can be used for a new account.
    await expect(makeUserWithEmail(s.client.email)).resolves.toBeTruthy();

    // The original details stay on record internally — but never the password hash.
    const [deleted] = await events(s.client.id);
    expect(deleted).toMatchObject({
      type: "ACCOUNT_DELETED",
      snapshot: {
        user: { email: s.client.email, name: s.client.name, phone: "050", deletedAt: null },
        bookingNotes: { [s.past.id]: "private note", [s.upcoming.id]: "private note" },
      },
      cancelled: [s.upcoming.id],
    });
    expect(deleted.raw).not.toContain("passwordHash");
  });

  it("also closes the professional side and frees the page address", async () => {
    const s = await scenario();
    const cancelled = await deleteAccount(s.proUser.id, NOW);

    expect(cancelled).toEqual([s.upcoming.id]);
    const profile = await db.professionalProfile.findUniqueOrThrow({ where: { id: s.profile.id } });
    expect(profile.closedAt).toEqual(NOW);
    expect(profile.slug).toBe(`deleted-${s.profile.id}`);
    expect(profile.bio).toBe("");

    const history = await events(s.proUser.id);
    expect(history.map((e) => e.type)).toEqual(["PROFILE_CLOSED", "ACCOUNT_DELETED"]);
    expect(history[1].snapshot.profile).toMatchObject({ slug: s.profile.slug, bio: "bio", closedAt: null });
  });

  it("refuses to delete an admin", async () => {
    const admin = await db.user.create({ data: { email: "acct-admin@test.local", name: "A", passwordHash: "x", role: "ADMIN" } });
    await expect(deleteAccount(admin.id, NOW)).rejects.toThrow();
  });
});

function makeUserWithEmail(email: string) {
  return db.user.create({ data: { email, name: "New", passwordHash: "x" } });
}
