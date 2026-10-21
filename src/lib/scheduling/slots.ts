import { DateTime } from "luxon";

/** Weekly working hours. weekday: 1 = Monday … 7 = Sunday. Minutes since local midnight. */
export type WeeklyRule = { weekday: number; startMinute: number; endMinute: number };

/** Overrides the weekly hours on one local date (yyyy-MM-dd). */
export type DateException = {
  date: string;
  isClosed: boolean;
  startMinute: number | null;
  endMinute: number | null;
};

export type Interval = { start: Date; end: Date };

export type SlotQuery = {
  timezone: string;
  rules: WeeklyRule[];
  exceptions: DateException[];
  /** Already-taken time, including each booking's trailing buffer. */
  busy: Interval[];
  durationMin: number;
  bufferMin: number;
  /** First local date to search (yyyy-MM-dd, in `timezone`). */
  fromDate: string;
  days: number;
  now: Date;
  minNoticeMinutes: number;
  bookingWindowDays: number;
  stepMin?: number;
};

export type DaySlots = { date: string; slots: string[] };

export function overlaps(a: Interval, b: Interval) {
  return a.start < b.end && b.start < a.end;
}

/** The wall-clock time `minute` minutes after midnight on `date`, in `zone`. DST-safe. */
export function localTime(date: string, minute: number, zone: string): DateTime {
  const day = DateTime.fromISO(date, { zone });
  if (minute >= 1440) return day.plus({ days: 1 }).startOf("day");
  return day.set({ hour: Math.floor(minute / 60), minute: minute % 60, second: 0, millisecond: 0 });
}

/** Working windows for one local date after applying exceptions. */
export function windowsForDate(
  date: string,
  zone: string,
  rules: WeeklyRule[],
  exceptions: DateException[],
): Interval[] {
  const exception = exceptions.find((e) => e.date === date);
  let ranges: { startMinute: number; endMinute: number }[];
  if (exception) {
    if (exception.isClosed || exception.startMinute == null || exception.endMinute == null) return [];
    ranges = [{ startMinute: exception.startMinute, endMinute: exception.endMinute }];
  } else {
    const weekday = DateTime.fromISO(date, { zone }).weekday;
    ranges = rules.filter((r) => r.weekday === weekday);
  }
  return ranges
    .filter((r) => r.endMinute > r.startMinute)
    .map((r) => ({
      start: localTime(date, r.startMinute, zone).toJSDate(),
      end: localTime(date, r.endMinute, zone).toJSDate(),
    }));
}

/**
 * Bookable start times per local date. A slot is offered when the appointment fits
 * inside a working window and the appointment plus its buffer overlaps nothing busy.
 */
export function computeSlots(q: SlotQuery): DaySlots[] {
  const step = q.stepMin ?? 15;
  const earliest = q.now.getTime() + q.minNoticeMinutes * 60_000;
  const today = DateTime.fromJSDate(q.now, { zone: q.timezone }).startOf("day");
  const lastDate = today.plus({ days: q.bookingWindowDays });
  const result: DaySlots[] = [];

  for (let i = 0; i < q.days; i++) {
    const day = DateTime.fromISO(q.fromDate, { zone: q.timezone }).plus({ days: i });
    if (day > lastDate) break;
    const date = day.toISODate()!;
    const slots: string[] = [];

    for (const window of windowsForDate(date, q.timezone, q.rules, q.exceptions)) {
      const windowEnd = window.end.getTime();
      for (let t = window.start.getTime(); t + q.durationMin * 60_000 <= windowEnd; t += step * 60_000) {
        if (t < earliest) continue;
        const blocked = { start: new Date(t), end: new Date(t + (q.durationMin + q.bufferMin) * 60_000) };
        if (q.busy.some((b) => overlaps(blocked, b))) continue;
        slots.push(new Date(t).toISOString());
      }
    }
    result.push({ date, slots: [...new Set(slots)].sort() });
  }
  return result;
}
