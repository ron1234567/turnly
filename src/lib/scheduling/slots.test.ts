import { describe, expect, it } from "vitest";
import { computeSlots, localTime, windowsForDate, type SlotQuery } from "./slots";

const TLV = "Asia/Jerusalem";

// Sunday–Thursday 09:00–12:00 (Israeli work week). weekday 7 = Sunday.
const rules = [7, 1, 2, 3, 4].map((weekday) => ({ weekday, startMinute: 9 * 60, endMinute: 12 * 60 }));

function query(overrides: Partial<SlotQuery> = {}): SlotQuery {
  return {
    timezone: TLV,
    rules,
    exceptions: [],
    busy: [],
    durationMin: 60,
    bufferMin: 0,
    fromDate: "2026-11-01", // a Sunday
    days: 1,
    now: new Date("2026-10-01T00:00:00Z"),
    minNoticeMinutes: 0,
    bookingWindowDays: 365,
    stepMin: 60,
    ...overrides,
  };
}

describe("computeSlots", () => {
  it("cuts working hours into slots in the professional's timezone", () => {
    const [day] = computeSlots(query());
    // Israel is UTC+2 in November.
    expect(day.slots).toEqual([
      "2026-11-01T07:00:00.000Z",
      "2026-11-01T08:00:00.000Z",
      "2026-11-01T09:00:00.000Z",
    ]);
  });

  it("offers nothing on days without working hours", () => {
    const [friday] = computeSlots(query({ fromDate: "2026-11-06" }));
    expect(friday.slots).toEqual([]);
  });

  it("skips slots that overlap a booking", () => {
    const busy = [{ start: new Date("2026-11-01T08:00:00Z"), end: new Date("2026-11-01T09:00:00Z") }];
    const [day] = computeSlots(query({ busy }));
    expect(day.slots).toEqual(["2026-11-01T07:00:00.000Z", "2026-11-01T09:00:00.000Z"]);
  });

  it("keeps the buffer after a slot free", () => {
    // 60 min + 30 min buffer: the 10:00 local slot would run into a booking at 11:15.
    const busy = [{ start: new Date("2026-11-01T09:15:00Z"), end: new Date("2026-11-01T09:45:00Z") }];
    const [day] = computeSlots(query({ busy, bufferMin: 30 }));
    expect(day.slots).toEqual(["2026-11-01T07:00:00.000Z"]);
  });

  it("respects a closed exception and custom-hours exception", () => {
    const closed = computeSlots(
      query({ exceptions: [{ date: "2026-11-01", isClosed: true, startMinute: null, endMinute: null }] }),
    );
    expect(closed[0].slots).toEqual([]);

    const custom = computeSlots(
      query({
        fromDate: "2026-11-06", // Friday, normally closed
        exceptions: [{ date: "2026-11-06", isClosed: false, startMinute: 8 * 60, endMinute: 9 * 60 }],
      }),
    );
    expect(custom[0].slots).toEqual(["2026-11-06T06:00:00.000Z"]);
  });

  it("drops slots inside the minimum notice period", () => {
    const [day] = computeSlots(
      query({ now: new Date("2026-11-01T06:30:00Z"), minNoticeMinutes: 60 }), // 08:30 local
    );
    expect(day.slots).toEqual(["2026-11-01T08:00:00.000Z", "2026-11-01T09:00:00.000Z"]);
  });

  it("stops at the booking window", () => {
    const days = computeSlots(
      query({ now: new Date("2026-11-01T00:00:00Z"), bookingWindowDays: 1, days: 5 }),
    );
    expect(days.map((d) => d.date)).toEqual(["2026-11-01", "2026-11-02"]);
  });

  it("handles the daylight-saving change (Israel, last Sunday of October 2026)", () => {
    // DST ends 2026-10-25 at 02:00 local; 09:00 local is UTC+2 that day, UTC+3 the day before.
    const [sunday] = computeSlots(query({ fromDate: "2026-10-25" }));
    expect(sunday.slots[0]).toBe("2026-10-25T07:00:00.000Z");
    const [thursday] = computeSlots(query({ fromDate: "2026-10-22" }));
    expect(thursday.slots[0]).toBe("2026-10-22T06:00:00.000Z");
  });

  it("works for other timezones", () => {
    const nyRules = [{ weekday: 1, startMinute: 9 * 60, endMinute: 10 * 60 }];
    const [monday] = computeSlots(
      query({ timezone: "America/New_York", rules: nyRules, fromDate: "2026-11-02" }),
    );
    expect(monday.slots).toEqual(["2026-11-02T14:00:00.000Z"]);
  });
});

describe("helpers", () => {
  it("treats minute 1440 as the next midnight", () => {
    expect(localTime("2026-11-01", 1440, TLV).toISO()).toBe("2026-11-02T00:00:00.000+02:00");
  });

  it("ignores inverted ranges", () => {
    expect(windowsForDate("2026-11-01", TLV, [{ weekday: 7, startMinute: 600, endMinute: 500 }], [])).toEqual([]);
  });
});
