"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { createSession, deleteSession } from "@/lib/auth/session";
import { safeNext } from "@/lib/auth/dal";
import { localeFrom } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";

export type AuthState = { error?: string; fields?: Record<string, string> } | undefined;

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.email().trim().toLowerCase(),
  phone: z.string().trim().max(30).optional(),
  password: z.string().min(8).max(200),
  role: z.enum(["CLIENT", "PRO"]),
});

export async function register(_: AuthState, formData: FormData): Promise<AuthState> {
  const locale = localeFrom(formData);
  const t = getDictionary(locale);
  const fields = Object.fromEntries(
    ["name", "email", "phone", "role"].map((k) => [k, String(formData.get(k) ?? "")]),
  );
  const parsed = registerSchema.safeParse({ ...fields, password: formData.get("password") });
  if (!parsed.success) return { error: t.auth.invalidInput, fields };

  const { name, email, phone, password, role } = parsed.data;
  if (await db.user.findUnique({ where: { email } })) return { error: t.auth.emailTaken, fields };

  const user = await db.user.create({
    data: { name, email, phone: phone || null, role, locale, passwordHash: await bcrypt.hash(password, 10) },
  });
  await createSession(user.id);
  redirect(role === "PRO" ? `/${locale}/pro/onboarding` : safeNext(formData.get("next"), `/${locale}`));
}

export async function login(_: AuthState, formData: FormData): Promise<AuthState> {
  const locale = localeFrom(formData);
  const t = getDictionary(locale);
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  const user = await db.user.findUnique({ where: { email } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return { error: t.auth.invalidCredentials, fields: { email } };
  }
  await createSession(user.id);
  const home = user.role === "PRO" ? `/${locale}/pro` : user.role === "ADMIN" ? `/${locale}/admin` : `/${locale}`;
  redirect(safeNext(formData.get("next"), home));
}

export async function logout(formData: FormData) {
  await deleteSession();
  redirect(`/${localeFrom(formData)}`);
}
