import { DEFAULT_SETTINGS, type IsoDate } from "@gahyki/thehotel";
import { addDays } from "@gahyki/thehotel/dates";
import { afterEach, describe, expect, it, vi } from "vitest";
import { searchBounds } from "./bounds";
import {
  addMonths,
  canCheckIn,
  canCheckOut,
  type DateRange,
  dayState,
  lastCheckOut,
  monthBounds,
  monthGrid,
  monthsShown,
  type PickerLimits,
  selectDay,
  shiftMonth,
  validRange,
  weekdayOf,
  weekdayOrder,
  weekStartOf,
} from "./calendar";

const d = (value: string) => value as IsoDate;
const limits: PickerLimits = { today: d("2026-12-30"), horizonDays: 540, maxNights: 30 };
const none: DateRange = { checkIn: null, checkOut: null };
const days = (grid: (IsoDate | null)[][]) => grid.flat().filter((cell): cell is IsoDate => cell !== null);

describe("month grid", () => {
  it("February 2027 has 28 days and no 29th", () => {
    const feb = days(monthGrid({ year: 2027, month: 2 }, 0));
    expect(feb).toHaveLength(28);
    expect(feb.at(-1)).toBe("2027-02-28");
    expect(feb).not.toContain("2027-02-29");
  });

  it("February 2028 has 29 days", () => {
    const feb = days(monthGrid({ year: 2028, month: 2 }, 0));
    expect(feb).toHaveLength(29);
    expect(feb.at(-1)).toBe("2028-02-29");
  });

  it("puts each day under its weekday and pads whole weeks", () => {
    // 1 February 2028 is a Tuesday, 29 February 2028 a Tuesday too.
    const sundayFirst = monthGrid({ year: 2028, month: 2 }, 0);
    expect(sundayFirst[0]).toEqual([null, null, "2028-02-01", "2028-02-02", "2028-02-03", "2028-02-04", "2028-02-05"]);
    expect(sundayFirst.at(-1)).toEqual(["2028-02-27", "2028-02-28", "2028-02-29", null, null, null, null]);
    const mondayFirst = monthGrid({ year: 2028, month: 2 }, 1);
    expect(mondayFirst[0]?.slice(0, 2)).toEqual([null, "2028-02-01"]);
    for (const grid of [sundayFirst, mondayFirst]) for (const week of grid) expect(week).toHaveLength(7);
    expect(weekdayOrder(0)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(weekdayOrder(1)).toEqual([1, 2, 3, 4, 5, 6, 0]);
  });

  it("months of 30 and 31 days, and a month that starts on the week's first day", () => {
    expect(days(monthGrid({ year: 2027, month: 4 }, 0))).toHaveLength(30);
    expect(days(monthGrid({ year: 2027, month: 12 }, 0))).toHaveLength(31);
    // 1 August 2027 is a Sunday: no padding before it.
    expect(monthGrid({ year: 2027, month: 8 }, 0)[0]?.[0]).toBe("2027-08-01");
    expect(monthGrid({ year: 2027, month: 8 }, 1)[0]?.slice(0, 7)).toEqual([
      null,
      null,
      null,
      null,
      null,
      null,
      "2027-08-01",
    ]);
  });

  it("December to January crosses the year, both ways", () => {
    expect(addMonths({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(addMonths({ year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 });
    expect(addMonths({ year: 2026, month: 12 }, 14)).toEqual({ year: 2028, month: 2 });
    expect(days(monthGrid({ year: 2026, month: 12 }, 0)).at(-1)).toBe("2026-12-31");
    expect(days(monthGrid({ year: 2027, month: 1 }, 0))[0]).toBe("2027-01-01");
  });

  it("a stay across the new year is one range", () => {
    const range = selectDay(selectDay(none, d("2026-12-31"), limits), d("2027-01-02"), limits);
    expect(range).toEqual({ checkIn: "2026-12-31", checkOut: "2027-01-02" });
    expect(dayState(d("2027-01-01"), range, limits).role).toBe("inside");
  });
});

describe("PageUp and PageDown", () => {
  it("keep the day of the month, or take the month's last day when it is shorter", () => {
    expect(shiftMonth(d("2027-01-31"), 1)).toBe("2027-02-28");
    expect(shiftMonth(d("2028-01-31"), 1)).toBe("2028-02-29");
    expect(shiftMonth(d("2028-03-31"), -1)).toBe("2028-02-29");
    expect(shiftMonth(d("2027-03-31"), 1)).toBe("2027-04-30");
    expect(shiftMonth(d("2027-01-15"), 1)).toBe("2027-02-15");
  });

  it("cross the year both ways", () => {
    expect(shiftMonth(d("2026-12-31"), 1)).toBe("2027-01-31");
    expect(shiftMonth(d("2027-01-30"), -1)).toBe("2026-12-30");
  });
});

describe("week start", () => {
  it("is Monday for zh-CN and Sunday for the other locales", () => {
    expect(weekStartOf("zh-CN")).toBe(1);
    for (const locale of ["en", "zh-TW", "ja", "ko"] as const) expect(weekStartOf(locale)).toBe(0);
  });
});

describe("today comes from the server, not the device", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("uses Tokyo's date even when the device is still on the day before", () => {
    vi.stubEnv("TZ", "Pacific/Honolulu");
    vi.useFakeTimers();
    // 05:30 on 29 December in Honolulu is already 00:30 on 30 December in Tokyo.
    vi.setSystemTime(new Date("2026-12-29T15:30:00Z"));
    expect([new Date().getDate(), new Date().getHours()]).toEqual([29, 5]);
    const bounds = searchBounds(new Date(), DEFAULT_SETTINGS);
    expect(bounds).toEqual({ today: "2026-12-30", horizonDays: 540, maxNights: 30, maxRooms: 4 });
    const fromServer: PickerLimits = { today: bounds.today, horizonDays: 540, maxNights: 30 };
    expect(dayState(d("2026-12-29"), none, fromServer)).toEqual({ disabled: true, role: null, today: false });
    expect(dayState(d("2026-12-30"), none, fromServer)).toEqual({ disabled: false, role: null, today: true });
  });

  it.each(["Pacific/Kiritimati", "Pacific/Pago_Pago", "UTC"])("places weekdays the same in %s", (zone) => {
    vi.stubEnv("TZ", zone);
    expect(weekdayOf(d("2028-02-29"))).toBe(2);
    expect(weekdayOf(d("2027-01-01"))).toBe(5);
    expect(monthGrid({ year: 2028, month: 2 }, 0)[0]?.[2]).toBe("2028-02-01");
  });
});

describe("which days can be picked", () => {
  it("disables days before today and after the booking horizon", () => {
    const last = addDays(limits.today, 540);
    expect(last).toBe("2028-06-22");
    expect(dayState(d("2026-12-29"), none, limits).disabled).toBe(true);
    expect(dayState(d("2026-12-30"), none, limits).disabled).toBe(false);
    expect(dayState(last, none, limits).disabled).toBe(false);
    expect(dayState(addDays(last, 1), none, limits).disabled).toBe(true);
    expect(selectDay(none, d("2026-12-29"), limits)).toBe(none);
    expect(selectDay(none, addDays(last, 1), limits)).toBe(none);
  });

  it("allows same-day check-in", () => {
    expect(selectDay(none, d("2026-12-30"), limits)).toEqual({ checkIn: "2026-12-30", checkOut: null });
  });

  it("check-out must be after check-in", () => {
    const start = selectDay(none, d("2027-03-10"), limits);
    expect(selectDay(start, d("2027-03-10"), limits)).toBe(start);
    expect(canCheckOut(d("2027-03-10"), d("2027-03-10"), limits)).toBe(false);
    expect(selectDay(start, d("2027-03-11"), limits)).toEqual({ checkIn: "2027-03-10", checkOut: "2027-03-11" });
  });

  it("a day before check-in starts again from that day", () => {
    const start = selectDay(none, d("2027-03-10"), limits);
    expect(dayState(d("2027-03-08"), start, limits).disabled).toBe(false);
    expect(selectDay(start, d("2027-03-08"), limits)).toEqual({ checkIn: "2027-03-08", checkOut: null });
  });

  it("at most 30 nights", () => {
    const start = selectDay(none, d("2027-03-10"), limits);
    expect(lastCheckOut(d("2027-03-10"), limits)).toBe("2027-04-09");
    expect(dayState(d("2027-04-09"), start, limits).disabled).toBe(false);
    expect(selectDay(start, d("2027-04-09"), limits).checkOut).toBe("2027-04-09");
    expect(dayState(d("2027-04-10"), start, limits).disabled).toBe(true);
    expect(selectDay(start, d("2027-04-10"), limits)).toBe(start);
  });

  it("the night limit comes from the server's settings", () => {
    const short = { ...limits, maxNights: 7 };
    const start = selectDay(none, d("2027-03-10"), short);
    expect(canCheckOut(d("2027-03-17"), d("2027-03-10"), short)).toBe(true);
    expect(selectDay(start, d("2027-03-18"), short)).toBe(start);
  });

  it("check-out may fall after the horizon when check-in is inside it", () => {
    const last = addDays(limits.today, 540);
    expect(canCheckOut(addDays(last, 30), last, limits)).toBe(true);
    expect(canCheckIn(addDays(last, 1), limits)).toBe(false);
    expect(monthBounds(limits)).toEqual({ first: { year: 2026, month: 12 }, last: { year: 2028, month: 7 } });
  });

  it("a stay across 29 February 2028 can be picked", () => {
    const range = selectDay(selectDay(none, d("2028-02-27"), limits), d("2028-03-01"), limits);
    expect(range).toEqual({ checkIn: "2028-02-27", checkOut: "2028-03-01" });
    expect(dayState(d("2028-02-29"), range, limits).role).toBe("inside");
    expect(selectDay(none, d("2028-02-29"), limits).checkIn).toBe("2028-02-29");
  });

  it("closed nights cannot be checked in on or stayed through, but check-out may be on one", () => {
    const closed: PickerLimits = { ...limits, closed: new Set(["2027-03-12", "2027-03-20"]) };
    expect(canCheckIn(d("2027-03-12"), closed)).toBe(false);
    const start = selectDay(none, d("2027-03-10"), closed);
    expect(lastCheckOut(d("2027-03-10"), closed)).toBe("2027-03-12");
    expect(selectDay(start, d("2027-03-12"), closed).checkOut).toBe("2027-03-12");
    expect(selectDay(start, d("2027-03-13"), closed)).toBe(start);
    expect(dayState(d("2027-03-13"), start, closed).disabled).toBe(true);
  });

  it("marks check-in, check-out and the nights between", () => {
    const range: DateRange = { checkIn: d("2027-03-10"), checkOut: d("2027-03-13") };
    expect(dayState(d("2027-03-10"), range, limits).role).toBe("checkIn");
    expect(dayState(d("2027-03-12"), range, limits).role).toBe("inside");
    expect(dayState(d("2027-03-13"), range, limits).role).toBe("checkOut");
    expect(dayState(d("2027-03-14"), range, limits).role).toBeNull();
    // With both picked, the next tap starts a new stay.
    expect(selectDay(range, d("2027-03-20"), limits)).toEqual({ checkIn: "2027-03-20", checkOut: null });
  });

  it("drops defaults that are no longer bookable", () => {
    expect(validRange({ checkIn: d("2026-12-01"), checkOut: d("2026-12-02") }, limits)).toEqual(none);
    expect(validRange({ checkIn: d("2027-01-01"), checkOut: d("2027-03-01") }, limits)).toEqual({
      checkIn: "2027-01-01",
      checkOut: null,
    });
    const ok: DateRange = { checkIn: d("2027-01-01"), checkOut: d("2027-01-03") };
    expect(validRange(ok, limits)).toBe(ok);
  });
});

describe("months shown at once", () => {
  it("two on wide screens; on a phone a second, stacked, while the first has under a week to check in", () => {
    // limits.today is 30 December: two check-in days left that month.
    expect(monthsShown({ year: 2026, month: 12 }, limits, true)).toBe(2);
    expect(monthsShown({ year: 2026, month: 12 }, limits, false)).toBe(2);
    expect(monthsShown({ year: 2027, month: 1 }, limits, false)).toBe(1);
    expect(monthsShown({ year: 2026, month: 12 }, { ...limits, today: d("2026-12-25") }, false)).toBe(1);
    expect(monthsShown({ year: 2026, month: 12 }, { ...limits, today: d("2026-12-26") }, false)).toBe(2);
  });
});
