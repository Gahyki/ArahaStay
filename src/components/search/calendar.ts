import type { IsoDate, Locale } from "@gahyki/thehotel/client";
import { addDays, compareIsoDates, daysInMonth } from "@gahyki/thehotel/dates";

// The date picker's model: IsoDate math only, never the device's clock or time zone.
// "today" comes from the server (Asia/Tokyo), as do the booking horizon and the night limit.

export interface PickerLimits {
  today: IsoDate;
  /** Check-in may be at most this many days after today. */
  horizonDays: number;
  maxNights: number;
  /** Nights that cannot be stayed (a property's closed nights). */
  closed?: ReadonlySet<string>;
}

export interface DateRange {
  checkIn: IsoDate | null;
  checkOut: IsoDate | null;
}

export interface YearMonth {
  year: number;
  /** 1-12 */
  month: number;
}

/** 0 = Sunday first, 1 = Monday first. */
export type WeekStart = 0 | 1;

const pad = (n: number) => String(n).padStart(2, "0");

export function isoDate(year: number, month: number, day: number): IsoDate {
  return `${year}-${pad(month)}-${pad(day)}` as IsoDate;
}

export function monthOf(date: IsoDate): YearMonth {
  return { year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) };
}

export function monthKey({ year, month }: YearMonth): string {
  return `${year}-${pad(month)}`;
}

export function addMonths({ year, month }: YearMonth, count: number): YearMonth {
  const index = year * 12 + (month - 1) + count;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export function compareMonths(a: YearMonth, b: YearMonth): number {
  return a.year * 12 + a.month - (b.year * 12 + b.month);
}

/** The same day of another month, or that month's last day (31 January to 28 or 29 February). */
export function shiftMonth(date: IsoDate, count: number): IsoDate {
  const target = addMonths(monthOf(date), count);
  const day = Math.min(Number(date.slice(8, 10)), daysInMonth(target.year, target.month));
  return isoDate(target.year, target.month, day);
}

// Weeks start on Monday in mainland China, on Sunday in Japan, Taiwan, Korea and the US.
export function weekStartOf(locale: Locale): WeekStart {
  return locale === "zh-CN" ? 1 : 0;
}

/** 0 = Sunday. Pure calendar arithmetic in UTC, so the device's zone never shifts it. */
export function weekdayOf(date: IsoDate): number {
  const { year, month } = monthOf(date);
  return new Date(Date.UTC(year, month - 1, Number(date.slice(8, 10)))).getUTCDay();
}

/** Weeks of seven cells; null pads the days before the 1st and after the last day of the month. */
export function monthGrid(month: YearMonth, weekStart: WeekStart): (IsoDate | null)[][] {
  const days = daysInMonth(month.year, month.month);
  const lead = (weekdayOf(isoDate(month.year, month.month, 1)) - weekStart + 7) % 7;
  const cells: (IsoDate | null)[] = Array.from({ length: lead }, () => null);
  for (let day = 1; day <= days; day++) cells.push(isoDate(month.year, month.month, day));
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (IsoDate | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** Weekday numbers (0 = Sunday) in column order. */
export function weekdayOrder(weekStart: WeekStart): number[] {
  return Array.from({ length: 7 }, (_, i) => (i + weekStart) % 7);
}

export function lastCheckIn(limits: PickerLimits): IsoDate {
  return addDays(limits.today, limits.horizonDays);
}

export function canCheckIn(date: IsoDate, limits: PickerLimits): boolean {
  return (
    compareIsoDates(date, limits.today) >= 0 &&
    compareIsoDates(date, lastCheckIn(limits)) <= 0 &&
    !limits.closed?.has(date)
  );
}

/** The latest check-out for a check-in: maxNights later, or the first closed night after it. */
export function lastCheckOut(checkIn: IsoDate, limits: PickerLimits): IsoDate {
  for (let nights = 1; nights < limits.maxNights; nights++) {
    const date = addDays(checkIn, nights);
    if (limits.closed?.has(date)) return date;
  }
  return addDays(checkIn, limits.maxNights);
}

export function canCheckOut(date: IsoDate, checkIn: IsoDate, limits: PickerLimits): boolean {
  return compareIsoDates(date, checkIn) > 0 && compareIsoDates(date, lastCheckOut(checkIn, limits)) <= 0;
}

/** True while the next tap picks the check-out. */
export function choosingCheckOut(range: DateRange): range is { checkIn: IsoDate; checkOut: null } {
  return range.checkIn !== null && range.checkOut === null;
}

/**
 * The first tap picks check-in, the next check-out. While choosing check-out, an earlier day starts again
 * from that day and a day past the last check-out does nothing. A day that is not allowed changes nothing.
 */
export function selectDay(range: DateRange, date: IsoDate, limits: PickerLimits): DateRange {
  if (choosingCheckOut(range)) {
    if (canCheckOut(date, range.checkIn, limits)) return { checkIn: range.checkIn, checkOut: date };
    if (compareIsoDates(date, range.checkIn) >= 0) return range;
  }
  if (canCheckIn(date, limits)) return { checkIn: date, checkOut: null };
  return range;
}

export type DayRole = "checkIn" | "checkOut" | "inside" | null;

export interface DayState {
  /** Tapping it would not change the range: shown greyed out. */
  disabled: boolean;
  role: DayRole;
  today: boolean;
}

export function dayState(date: IsoDate, range: DateRange, limits: PickerLimits): DayState {
  const role: DayRole =
    date === range.checkIn
      ? "checkIn"
      : date === range.checkOut
        ? "checkOut"
        : range.checkIn &&
            range.checkOut &&
            compareIsoDates(date, range.checkIn) > 0 &&
            compareIsoDates(date, range.checkOut) < 0
          ? "inside"
          : null;
  const enabled = selectDay(range, date, limits) !== range;
  return { disabled: !enabled && role === null, role, today: date === limits.today };
}

/** The months the picker can show: from today's month to the month of the latest possible check-out. */
export function monthBounds(limits: PickerLimits): { first: YearMonth; last: YearMonth } {
  return { first: monthOf(limits.today), last: monthOf(addDays(lastCheckIn(limits), limits.maxNights)) };
}

const FEW_CHECK_IN_DAYS = 7;

/**
 * Months shown at once: two side by side on wide screens. A phone shows one, or two stacked when the first has
 * fewer than a week of check-in days left (the end of this month), so the next is in view without a tap.
 */
export function monthsShown(visible: YearMonth, limits: PickerLimits, wide: boolean): number {
  if (wide) return 2;
  const days = monthGrid(visible, 0)
    .flat()
    .filter((date): date is IsoDate => date !== null && canCheckIn(date, limits));
  return days.length < FEW_CHECK_IN_DAYS ? 2 : 1;
}

export function clampMonth(month: YearMonth, limits: PickerLimits): YearMonth {
  const { first, last } = monthBounds(limits);
  if (compareMonths(month, first) < 0) return first;
  if (compareMonths(month, last) > 0) return last;
  return month;
}

/** A range kept only when it is still valid for these limits (e.g. defaults from an old link). */
export function validRange(range: DateRange, limits: PickerLimits): DateRange {
  if (!range.checkIn || !canCheckIn(range.checkIn, limits)) return { checkIn: null, checkOut: null };
  if (!range.checkOut || !canCheckOut(range.checkOut, range.checkIn, limits)) {
    return { checkIn: range.checkIn, checkOut: null };
  }
  return range;
}
