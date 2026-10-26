/**
 * Development seed: categories, demo professionals, a demo client and an admin.
 * Wipes existing data first. Run with `npm run db:seed`. Only runs against a local SQLite file.
 *
 * `--categories-only` just upserts the categories and deletes nothing; that is the mode used for a
 * deployed (Turso) database: `npx tsx prisma/seed.ts --categories-only` with the Turso env vars set.
 *
 * Demo accounts (all use the password `demo1234`):
 *   client@demo.test   — client with a couple of bookings
 *   avi@demo.test      — barber (pro)
 *   maya@demo.test     — physiotherapist (pro)
 *   daniel@demo.test   — math tutor (pro)
 *   noa@demo.test      — lawyer (pro)
 *   admin@demo.test    — admin
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { DateTime } from "luxon";
import { databaseConfig, db } from "../src/lib/db";

if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed a production database");

const CATEGORIES_ONLY = process.argv.includes("--categories-only");
if (!CATEGORIES_ONLY && !databaseConfig().url.startsWith("file:")) {
  throw new Error("The full demo seed wipes data; it only runs against a local SQLite file. Use --categories-only.");
}
const PASSWORD = "demo1234";
const TZ = "Asia/Jerusalem";

const categories = [
  ["barber", "Barber", "ספר", "💈"],
  ["hair-salon", "Hair salon", "מספרה", "💇"],
  ["doctor", "Doctor", "רופא/ה", "🩺"],
  ["dentist", "Dentist", "רופא/ת שיניים", "🦷"],
  ["physiotherapy", "Physiotherapy", "פיזיותרפיה", "🦴"],
  ["psychologist", "Psychologist", "פסיכולוג/ית", "🧠"],
  ["lawyer", "Lawyer", "עורך/ת דין", "⚖️"],
  ["accountant", "Accountant", "רואה חשבון", "📊"],
  ["tutor", "Tutor", "מורה פרטי/ת", "📚"],
  ["personal-trainer", "Personal trainer", "מאמן/ת כושר", "🏋️"],
  ["beauty", "Beauty & nails", "יופי וציפורניים", "💅"],
  ["veterinarian", "Veterinarian", "וטרינר/ית", "🐾"],
] as const;

type ProSeed = {
  email: string;
  name: string;
  category: string;
  slug: string;
  displayName: string;
  city: string;
  address: string;
  bio: string;
  hours: [weekday: number, start: string, end: string][];
  services: { name: string; description?: string; durationMin: number; bufferMin?: number; price: number }[];
};

const SUN_THU = [7, 1, 2, 3, 4];
const range = (days: number[], start: string, end: string) =>
  days.map((d) => [d, start, end] as [number, string, string]);

const pros: ProSeed[] = [
  {
    email: "avi@demo.test",
    name: "Avi Mizrahi",
    category: "barber",
    slug: "avi-barbershop",
    displayName: "Avi's Barbershop",
    city: "Tel Aviv",
    address: "Dizengoff 120",
    bio: "Classic cuts and hot-towel shaves for 15 years. Walk-ins welcome, but booking guarantees your chair.",
    hours: [...range(SUN_THU, "09:00", "19:00"), [5, "08:00", "14:00"]],
    services: [
      { name: "Men's haircut", durationMin: 30, price: 80 },
      { name: "Beard trim", durationMin: 15, price: 40 },
      { name: "Haircut + beard", durationMin: 45, price: 110 },
    ],
  },
  {
    email: "maya@demo.test",
    name: "Maya Levi",
    category: "physiotherapy",
    slug: "dr-maya-levi",
    displayName: "Dr. Maya Levi — Physiotherapy",
    city: "Haifa",
    address: "Herzl 45, 2nd floor",
    bio: "Sports injuries, back and neck pain, post-surgery rehabilitation.",
    hours: [...range(SUN_THU, "08:00", "13:00"), ...range(SUN_THU, "15:00", "19:00")],
    services: [
      { name: "Initial assessment", description: "Full examination and treatment plan.", durationMin: 60, bufferMin: 15, price: 350 },
      { name: "Follow-up treatment", durationMin: 45, bufferMin: 15, price: 280 },
    ],
  },
  {
    email: "daniel@demo.test",
    name: "Daniel Cohen",
    category: "tutor",
    slug: "daniel-math",
    displayName: "Daniel Cohen — Math Tutor",
    city: "Jerusalem",
    address: "",
    bio: "High-school and Bagrut math, 4 and 5 units. Lessons in person or on Zoom.",
    hours: range(SUN_THU, "14:00", "21:00"),
    services: [
      { name: "Private lesson", durationMin: 60, price: 150 },
      { name: "Exam preparation", durationMin: 90, bufferMin: 10, price: 220 },
    ],
  },
  {
    email: "noa@demo.test",
    name: "Noa Ben-David",
    category: "lawyer",
    slug: "noa-ben-david-law",
    displayName: "Adv. Noa Ben-David",
    city: "Tel Aviv",
    address: "Rothschild 22",
    bio: "Real estate, contracts and small-business law.",
    hours: range(SUN_THU, "09:00", "17:00"),
    services: [
      { name: "Free introductory call", durationMin: 20, bufferMin: 10, price: 0 },
      { name: "Contract review meeting", durationMin: 60, price: 500 },
    ],
  },
];

const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

/** The next local date (from tomorrow) that falls on one of `weekdays`, at `hhmm`. */
function nextWorkday(weekdays: number[], hhmm: string, skip = 0) {
  let day = DateTime.now().setZone(TZ).startOf("day").plus({ days: 1 });
  let found = 0;
  for (;;) {
    if (weekdays.includes(day.weekday) && found++ === skip) break;
    day = day.plus({ days: 1 });
  }
  return day.set({ hour: Number(hhmm.slice(0, 2)), minute: Number(hhmm.slice(3)) }).toJSDate();
}

async function main() {
  if (CATEGORIES_ONLY) {
    for (const [i, [slug, nameEn, nameHe, icon]] of categories.entries()) {
      await db.category.upsert({ where: { slug }, create: { slug, nameEn, nameHe, icon, sortOrder: i }, update: {} });
    }
    console.log(`Upserted ${categories.length} categories; nothing else changed.`);
    return;
  }

  // Children before parents.
  await db.notification.deleteMany();
  await db.booking.deleteMany();
  await db.calendarConnection.deleteMany();
  await db.availabilityException.deleteMany();
  await db.availabilityRule.deleteMany();
  await db.service.deleteMany();
  await db.professionalProfile.deleteMany();
  await db.user.deleteMany();
  await db.category.deleteMany();

  const categoryIds: Record<string, string> = {};
  for (const [i, [slug, nameEn, nameHe, icon]] of categories.entries()) {
    categoryIds[slug] = (await db.category.create({ data: { slug, nameEn, nameHe, icon, sortOrder: i } })).id;
  }

  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  await db.user.create({ data: { email: "admin@demo.test", name: "Site Admin", role: "ADMIN", passwordHash } });
  const client = await db.user.create({
    data: { email: "client@demo.test", name: "Dana Shapiro", phone: "050-0000000", passwordHash },
  });

  const serviceIds: Record<string, { id: string; professionalId: string; durationMin: number; bufferMin: number; priceCents: number }> = {};
  for (const pro of pros) {
    const user = await db.user.create({ data: { email: pro.email, name: pro.name, role: "PRO", passwordHash } });
    const profile = await db.professionalProfile.create({
      data: {
        userId: user.id,
        slug: pro.slug,
        displayName: pro.displayName,
        categoryId: categoryIds[pro.category],
        city: pro.city,
        address: pro.address,
        bio: pro.bio,
        timezone: TZ,
        isPublished: true,
        availabilityRules: {
          create: pro.hours.map(([weekday, start, end]) => ({ weekday, startMinute: toMinutes(start), endMinute: toMinutes(end) })),
        },
      },
    });
    for (const s of pro.services) {
      const service = await db.service.create({
        data: {
          professionalId: profile.id,
          name: s.name,
          description: s.description ?? "",
          durationMin: s.durationMin,
          bufferMin: s.bufferMin ?? 0,
          priceCents: s.price * 100,
          currency: "ILS",
        },
      });
      serviceIds[`${pro.slug}/${s.name}`] = service;
    }
  }

  const book = async (key: string, startAt: Date, notes = "") => {
    const s = serviceIds[key];
    await db.booking.create({
      data: {
        professionalId: s.professionalId,
        clientId: client.id,
        serviceId: s.id,
        startAt,
        endAt: new Date(startAt.getTime() + s.durationMin * 60_000),
        bufferMin: s.bufferMin,
        priceCents: s.priceCents,
        currency: "ILS",
        notes,
      },
    });
  };
  await book("avi-barbershop/Men's haircut", nextWorkday(SUN_THU, "10:00"), "Short on the sides, please.");
  await book("dr-maya-levi/Initial assessment", nextWorkday(SUN_THU, "08:00", 1), "Lower back pain for two weeks.");

  console.log(`Seeded ${categories.length} categories, ${pros.length} professionals, 1 client, 1 admin.`);
}

main()
  .then(() => db.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await db.$disconnect();
    process.exit(1);
  });
