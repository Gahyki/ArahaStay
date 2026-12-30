import { DEFAULT_SETTINGS, type IsoDate, type Stay } from "@gahyki/thehotel";
import { addDays, isIsoDate, nextLeapDay, nightsBetween, todayInHotelZone } from "@gahyki/thehotel/dates";

// Every date the seed books or reserves, as a pure function of today in Asia/Tokyo, for the seed and the E2E tests.

export const SLUGS = {
  arahaBeach: "araha-beach",
  americanVillage: "american-village",
  miyakojima: "miyakojima",
} as const;

export const LAST_ROOM_LANES = 10;
export const OPEN_LANES = 64;
const E2E_FROM_DAY = 100;
const ONE_LEFT_DAY = 21;
const LEAP_MARGIN_NIGHTS = 3;

export interface SeedPlan {
  today: IsoDate;
  /** Rooms are on sale every night of [today, inventoryEnd): every stay that can start inside the horizon. */
  inventoryEnd: IsoDate;
  /** The next 29 February while it is inside the booking horizon (2028-02-29 from today); otherwise null. */
  leapDay: IsoDate | null;
  /** 27 February to 1 March around leapDay (from today if later): open everywhere but Araha Beach's Double King. */
  leapStay: Stay | null;
  /** Booked out by the seed: Araha Beach's Double King on leapDay, and every room of American Village tonight. */
  soldOut: { arahaBeachDoubleKing: Stay | null; americanVillage: Stay };
  /** One night on which one of Araha Beach's two Double King rooms is booked ("Only 1 left"). No test books it. */
  oneLeft: Stay;
  /** One-night stays on which Araha Beach has a single Double King room: one per last-room race. */
  lastRoom: Stay[];
  /** One-night stays with nothing booked at any property: one per E2E test that holds or books. */
  open: Stay[];
}

const night = (date: IsoDate): Stay => ({ checkIn: date, checkOut: addDays(date, 1) });
const later = (a: IsoDate, b: IsoDate): IsoDate => (a > b ? a : b);

function nightsFrom(from: IsoDate, count: number, skip: (date: IsoDate) => boolean): IsoDate[] {
  const nights: IsoDate[] = [];
  for (let date = from; nights.length < count; date = addDays(date, 1)) if (!skip(date)) nights.push(date);
  return nights;
}

export function seedPlan(today: IsoDate): SeedPlan {
  const { bookingHorizonDays, maxStayNights } = DEFAULT_SETTINGS;
  const leap = nextLeapDay(today);
  const leapDay = nightsBetween(today, leap) <= bookingHorizonDays ? leap : null;
  const nearLeap = (date: IsoDate) => leapDay !== null && Math.abs(nightsBetween(leapDay, date)) <= LEAP_MARGIN_NIGHTS;
  const e2e = nightsFrom(addDays(today, E2E_FROM_DAY), LAST_ROOM_LANES + OPEN_LANES, nearLeap);
  const [oneLeft] = nightsFrom(addDays(today, ONE_LEFT_DAY), 1, nearLeap) as [IsoDate];
  return {
    today,
    inventoryEnd: addDays(today, bookingHorizonDays + maxStayNights),
    leapDay,
    leapStay: leapDay ? { checkIn: later(addDays(leapDay, -2), today), checkOut: addDays(leapDay, 1) } : null,
    soldOut: { arahaBeachDoubleKing: leapDay ? night(leapDay) : null, americanVillage: night(today) },
    oneLeft: night(oneLeft),
    lastRoom: e2e.slice(0, LAST_ROOM_LANES).map(night),
    open: e2e.slice(LAST_ROOM_LANES).map(night),
  };
}

/** SEED_TODAY when set (YYYY-MM-DD), otherwise today in Asia/Tokyo. */
export function seedToday(env: Readonly<Record<string, string | undefined>> = process.env, now = new Date()): IsoDate {
  const value = env.SEED_TODAY;
  if (value === undefined || value === "") return todayInHotelZone(now);
  if (!isIsoDate(value)) throw new Error("SEED_TODAY must be a real date, YYYY-MM-DD");
  return value;
}
