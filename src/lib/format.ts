import type { Locale } from "@/i18n/config";

const intlLocale = (locale: Locale) => (locale === "he" ? "he-IL" : "en-US");

export function formatMoney(cents: number, currency: string, locale: Locale) {
  return new Intl.NumberFormat(intlLocale(locale), {
    style: "currency",
    currency,
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

export function formatDateTime(date: Date | string, timeZone: string, locale: Locale) {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(date));
}

export function formatDate(date: Date | string, timeZone: string, locale: Locale, long = false) {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone,
    weekday: long ? "long" : "short",
    day: "numeric",
    month: long ? "long" : "short",
  }).format(new Date(date));
}

export function formatTime(date: Date | string, timeZone: string, locale: Locale) {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(date));
}

/** 540 -> "09:00" */
export function minutesToHHMM(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** "09:00" -> 540; "24:00" -> 1440; invalid -> null */
export function hhmmToMinutes(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  return Number(match[2]) < 60 && minutes <= 1440 ? minutes : null;
}

export function categoryName(category: { nameEn: string; nameHe: string }, locale: Locale) {
  return locale === "he" ? category.nameHe : category.nameEn;
}

/** Display days in the locale's usual week order (Sunday first in Hebrew). ISO weekday numbers. */
export function weekdayOrder(locale: Locale) {
  return locale === "he" ? [7, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 7];
}

export function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}
