"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { reopenProfessionalProfile } from "@/lib/account";
import { getCurrentUser } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { hhmmToMinutes, slugify } from "@/lib/format";
import { localeFrom, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";

export type FormState = { error?: string; ok?: boolean; fieldErrors?: Record<string, string> } | undefined;

/** Any signed-in client or professional; admins don't get a professional side. */
async function requireAccount(locale: Locale) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/login`);
  if (user.role === "ADMIN") redirect(`/${locale}/admin`);
  return user;
}

async function requireProfile(locale: Locale) {
  const user = await requireAccount(locale);
  if (!user.professional) redirect(`/${locale}/pro/onboarding`);
  return user.professional;
}

function isValidTimezone(timeZone: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone });
    return true;
  } catch {
    return false;
  }
}

const profileSchema = z.object({
  displayName: z.string().trim().min(2).max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    .min(3)
    .max(40),
  categoryId: z.string().min(1),
  city: z.string().trim().max(80),
  address: z.string().trim().max(160),
  timezone: z.string().min(1).refine(isValidTimezone),
  bio: z.string().trim().max(2000),
});

const policySchema = z.object({
  cancellationPolicyHours: z.coerce.number().int().min(0).max(24 * 14),
  minNoticeMinutes: z.coerce.number().int().min(0).max(60 * 24 * 7),
  bookingWindowDays: z.coerce.number().int().min(1).max(365),
});

/** Creates the profile during onboarding, or updates it from settings. */
export async function saveProfile(_: FormState, formData: FormData): Promise<FormState> {
  const locale = localeFrom(formData);
  const t = getDictionary(locale);
  const user = await requireAccount(locale);

  const raw = Object.fromEntries(formData);
  if (!raw.slug && typeof raw.displayName === "string") raw.slug = slugify(raw.displayName);
  const parsed = profileSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors = Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), t.auth.invalidInput]));
    return { error: t.auth.invalidInput, fieldErrors };
  }
  const data = parsed.data;

  const slugOwner = await db.professionalProfile.findUnique({ where: { slug: data.slug } });
  if (slugOwner && slugOwner.userId !== user.id) {
    return { error: t.profile.slugTaken, fieldErrors: { slug: t.profile.slugTaken } };
  }
  if (!(await db.category.findUnique({ where: { id: data.categoryId } }))) return { error: t.auth.invalidInput };

  if (user.professional) {
    const policies = policySchema.safeParse(raw);
    if (!policies.success) return { error: t.auth.invalidInput };
    await db.professionalProfile.update({ where: { userId: user.id }, data: { ...data, ...policies.data } });
    revalidatePath(`/${locale}`, "layout");
    return { ok: true };
  }

  // A previously closed profile is reopened (as a draft) with the new details, keeping its services and hours.
  if (await reopenProfessionalProfile(user.id, data)) {
    revalidatePath(`/${locale}`, "layout");
    redirect(`/${locale}/pro`);
  }

  // New profile: start with typical working hours so the pro only has to adjust them.
  // A client who becomes a professional keeps the same account and their bookings.
  const workdays = data.timezone === "Asia/Jerusalem" ? [7, 1, 2, 3, 4] : [1, 2, 3, 4, 5];
  await db.$transaction([
    db.professionalProfile.create({
      data: {
        ...data,
        userId: user.id,
        availabilityRules: {
          create: workdays.map((weekday) => ({ weekday, startMinute: 9 * 60, endMinute: 17 * 60 })),
        },
      },
    }),
    db.user.update({ where: { id: user.id }, data: { role: "PRO" } }),
  ]);
  revalidatePath(`/${locale}`, "layout");
  redirect(`/${locale}/pro/services`);
}

export async function setPublished(formData: FormData) {
  const locale = localeFrom(formData);
  const pro = await requireProfile(locale);
  await db.professionalProfile.update({
    where: { id: pro.id },
    data: { isPublished: formData.get("publish") === "1" },
  });
  revalidatePath(`/${locale}`, "layout");
}

const serviceSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500),
  durationMin: z.coerce.number().int().min(5).max(8 * 60),
  bufferMin: z.coerce.number().int().min(0).max(120),
  price: z.coerce.number().min(0).max(1_000_000),
  currency: z.enum(["ILS", "USD", "EUR", "GBP"]),
});

export async function saveService(_: FormState, formData: FormData): Promise<FormState> {
  const locale = localeFrom(formData);
  const t = getDictionary(locale);
  const pro = await requireProfile(locale);
  const parsed = serviceSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: t.auth.invalidInput };
  const { price, ...rest } = parsed.data;
  const data = { ...rest, priceCents: Math.round(price * 100) };

  const id = formData.get("id");
  if (typeof id === "string" && id) {
    const { count } = await db.service.updateMany({ where: { id, professionalId: pro.id }, data });
    if (count === 0) return { error: t.common.errorGeneric };
  } else {
    await db.service.create({ data: { ...data, professionalId: pro.id } });
  }
  revalidatePath(`/${locale}`, "layout");
  return { ok: true };
}

export async function toggleService(formData: FormData) {
  const locale = localeFrom(formData);
  const pro = await requireProfile(locale);
  await db.service.updateMany({
    where: { id: String(formData.get("id")), professionalId: pro.id },
    data: { active: formData.get("active") === "1" },
  });
  revalidatePath(`/${locale}`, "layout");
}

const hoursSchema = z
  .array(z.object({ weekday: z.number().int().min(1).max(7), start: z.string(), end: z.string() }))
  .max(100);

export async function saveWeeklyHours(_: FormState, formData: FormData): Promise<FormState> {
  const locale = localeFrom(formData);
  const t = getDictionary(locale);
  const pro = await requireProfile(locale);

  let ranges;
  try {
    ranges = hoursSchema.parse(JSON.parse(String(formData.get("hours") ?? "[]")));
  } catch {
    return { error: t.common.errorGeneric };
  }
  const rules = ranges.map((r) => ({
    weekday: r.weekday,
    startMinute: hhmmToMinutes(r.start),
    endMinute: r.end === "00:00" ? 1440 : hhmmToMinutes(r.end),
  }));
  if (rules.some((r) => r.startMinute == null || r.endMinute == null || r.endMinute <= r.startMinute)) {
    return { error: t.availability.invalidRange };
  }

  await db.$transaction([
    db.availabilityRule.deleteMany({ where: { professionalId: pro.id } }),
    db.availabilityRule.createMany({
      data: rules.map((r) => ({ professionalId: pro.id, weekday: r.weekday, startMinute: r.startMinute!, endMinute: r.endMinute! })),
    }),
  ]);
  revalidatePath(`/${locale}`, "layout");
  return { ok: true };
}

export async function addException(_: FormState, formData: FormData): Promise<FormState> {
  const locale = localeFrom(formData);
  const t = getDictionary(locale);
  const pro = await requireProfile(locale);

  const date = String(formData.get("date") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: t.auth.invalidInput };
  const isClosed = formData.get("isClosed") === "on";
  const startMinute = isClosed ? null : hhmmToMinutes(String(formData.get("start") ?? ""));
  const endMinute = isClosed ? null : hhmmToMinutes(String(formData.get("end") ?? ""));
  if (!isClosed && (startMinute == null || endMinute == null || endMinute <= startMinute)) {
    return { error: t.availability.invalidRange };
  }
  const note = String(formData.get("note") ?? "").slice(0, 200);
  const data = { isClosed, startMinute, endMinute, note };

  await db.availabilityException.upsert({
    where: { professionalId_date: { professionalId: pro.id, date } },
    create: { professionalId: pro.id, date, ...data },
    update: data,
  });
  revalidatePath(`/${locale}`, "layout");
  return { ok: true };
}

export async function deleteException(formData: FormData) {
  const locale = localeFrom(formData);
  const pro = await requireProfile(locale);
  await db.availabilityException.deleteMany({ where: { id: String(formData.get("id")), professionalId: pro.id } });
  revalidatePath(`/${locale}`, "layout");
}
