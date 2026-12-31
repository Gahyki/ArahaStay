import { DEFAULT_SETTINGS, type IsoDate, type Stay } from "@gahyki/thehotel";
import { addDays, isIsoDate, nextLeapDay, nightsBetween, todayInZone } from "@gahyki/thehotel/dates";
import { SITE_TIME_ZONE } from "../i18n/hotel.ts";

// Every date the seed books or reserves, as a pure function of today in Asia/Tokyo, for the seed and the E2E tests.

export const SLUGS = {
  arahaStay: "araha-stay",
} as const;

export const LAST_ROOM_LANES = 10;
export const OPEN_LANES = 192;
const E2E_FROM_DAY = 100;
const BUSY_FROM_DAY = 1;
const BUSY_NIGHTS = 4;
const ONE_LEFT_DAY = 21;
const LEAP_MARGIN_NIGHTS = 3;

export interface SeedPlan {
  today: IsoDate;
  /** Rooms are on sale every night of [today, inventoryEnd): every stay that can start inside the horizon. */
  inventoryEnd: IsoDate;
  /** The next 29 February while it is inside the booking horizon (2028-02-29 from today); otherwise null. */
  leapDay: IsoDate | null;
  /** 27 February to 1 March around leapDay (from today if later): open in every tier but the top one. */
  leapStay: Stay | null;
  /** Four nights from tomorrow (later when 29 February is near) that the seed's first arrivals fill. */
  busy: Stay;
  /** Booked out by the seed: every unit on busy's second night, and the top tier on leapDay. */
  soldOut: { building: Stay; topTier: Stay | null };
  /** One night on which one of the two Large Family Suites is booked ("Only 1 left"). No test books it. */
  oneLeft: Stay;
  /** One-night stays with nothing booked, one per last-room race (the top tier has a single unit). */
  lastRoom: Stay[];
  /** One-night stays with nothing booked: one per E2E test that holds or books. */
  open: Stay[];
}

const night = (date: IsoDate): Stay => ({ checkIn: date, checkOut: addDays(date, 1) });
const later = (a: IsoDate, b: IsoDate): IsoDate => (a > b ? a : b);

/** The first `count` nights from `from` on that `skip` leaves. */
function nightsFrom(from: IsoDate, count: number, skip: (date: IsoDate) => boolean): IsoDate[] {
  const nights: IsoDate[] = [];
  for (let date = from; nights.length < count; date = addDays(date, 1)) if (!skip(date)) nights.push(date);
  return nights;
}

/** The first stay of `nights` nights from `from` on that has no night `skip` takes. */
export function stayFrom(from: IsoDate, nights: number, skip: (date: IsoDate) => boolean): Stay {
  for (let start = from; ; start = addDays(start, 1)) {
    const dates = Array.from({ length: nights }, (_, index) => addDays(start, index));
    if (!dates.some(skip)) return { checkIn: start, checkOut: addDays(start, nights) };
  }
}

export function seedPlan(today: IsoDate): SeedPlan {
  const { bookingHorizonDays, maxStayNights } = DEFAULT_SETTINGS;
  const leap = nextLeapDay(today);
  const leapDay = nightsBetween(today, leap) <= bookingHorizonDays ? leap : null;
  const nearLeap = (date: IsoDate) => leapDay !== null && Math.abs(nightsBetween(leapDay, date)) <= LEAP_MARGIN_NIGHTS;
  const busy = stayFrom(addDays(today, BUSY_FROM_DAY), BUSY_NIGHTS, nearLeap);
  const inBusy = (date: IsoDate) => date >= busy.checkIn && date < busy.checkOut;
  const [oneLeft] = nightsFrom(addDays(today, ONE_LEFT_DAY), 1, (date) => nearLeap(date) || inBusy(date)) as [IsoDate];
  const e2e = nightsFrom(addDays(today, E2E_FROM_DAY), LAST_ROOM_LANES + OPEN_LANES, nearLeap);
  return {
    today,
    inventoryEnd: addDays(today, bookingHorizonDays + maxStayNights),
    leapDay,
    leapStay: leapDay ? { checkIn: later(addDays(leapDay, -2), today), checkOut: addDays(leapDay, 1) } : null,
    busy,
    soldOut: { building: night(addDays(busy.checkIn, 1)), topTier: leapDay ? night(leapDay) : null },
    oneLeft: night(oneLeft),
    lastRoom: e2e.slice(0, LAST_ROOM_LANES).map(night),
    open: e2e.slice(LAST_ROOM_LANES).map(night),
  };
}

/** The nights the plan keeps for its edge cases and the E2E tests: any other seeded booking stays off them. */
export function keptNights(plan: SeedPlan): (date: IsoDate) => boolean {
  const e2e = new Set([...plan.lastRoom, ...plan.open, plan.oneLeft].map((stay) => stay.checkIn));
  const { leapDay, busy } = plan;
  return (date) =>
    e2e.has(date) ||
    (date >= busy.checkIn && date < busy.checkOut) ||
    (leapDay !== null && Math.abs(nightsBetween(leapDay, date)) <= LEAP_MARGIN_NIGHTS);
}

/** SEED_TODAY when set (YYYY-MM-DD), otherwise today in Asia/Tokyo. */
export function seedToday(env: Readonly<Record<string, string | undefined>> = process.env, now = new Date()): IsoDate {
  const value = env.SEED_TODAY;
  if (value === undefined || value === "") return todayInZone(now, SITE_TIME_ZONE);
  if (!isIsoDate(value)) throw new Error("SEED_TODAY must be a real date, YYYY-MM-DD");
  return value;
}
