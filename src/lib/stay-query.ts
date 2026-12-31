import type { HotelSettings, Occupancy, Stay } from "@gahyki/thehotel";
import { type FieldIssue, isHotelError } from "@gahyki/thehotel/client";
import { assertBookableStay, parseStay } from "@gahyki/thehotel/dates";
import { SITE_TIME_ZONE } from "@/i18n/hotel";
import { isId } from "./ids";

// The stay in a URL, shared by search, the property page and booking:
// ?checkIn=YYYY-MM-DD&checkOut=YYYY-MM-DD&guests=N&rooms=N&tier=<tier id>
export const STAY_PARAMS = ["checkIn", "checkOut", "guests", "rooms", "tier"] as const;
export type StayParam = (typeof STAY_PARAMS)[number];

export interface StayQuery {
  /** Null until the guest picks dates. */
  stay: Stay | null;
  guests: number;
  rooms: number;
  /** A tier id (TierView.id), TheHotel's minTier: that tier and the ones above it; null for every tier. */
  tier: string | null;
}

export const DEFAULT_STAY_QUERY: StayQuery = { stay: null, guests: 2, rooms: 1, tier: null };

export interface StayQueryContext {
  /** The server's clock, never the browser's: "today" is the buildings' (SITE_TIME_ZONE). */
  now: Date;
  settings: Pick<HotelSettings, "maxStayNights" | "bookingHorizonDays" | "maxRoomsPerHold">;
}

/** Each issue's path is the URL parameter to show the error on. Invalid values fall back to the defaults. */
export interface ReadStayQuery {
  query: StayQuery;
  issues: FieldIssue[];
}

export type ParamSource = URLSearchParams | Readonly<Record<string, string | string[] | undefined>>;

/** A query value's first value; null when absent or empty. */
export function firstParam(value: string | string[] | null | undefined): string | null {
  const one = Array.isArray(value) ? value[0] : value;
  return one === undefined || one === null || one === "" ? null : one;
}

/** The parameter's first value; null when absent or empty. */
export function param(source: ParamSource, name: string): string | null {
  return firstParam(source instanceof URLSearchParams ? source.get(name) : source[name]);
}

export function readStayQuery(source: ParamSource, context: StayQueryContext): ReadStayQuery {
  const read = (name: StayParam) => param(source, name);
  const issues: FieldIssue[] = [];
  const query = { ...DEFAULT_STAY_QUERY };

  const checkIn = read("checkIn");
  const checkOut = read("checkOut");
  if (checkIn !== null || checkOut !== null) {
    try {
      const stay = parseStay({ checkIn, checkOut });
      assertBookableStay(stay, { now: context.now, timeZone: SITE_TIME_ZONE, settings: context.settings });
      query.stay = stay;
    } catch (error) {
      if (!isHotelError(error)) throw error;
      issues.push(...(error.details.issues ?? []));
    }
  }

  const guests = count(read("guests"));
  const rooms = count(read("rooms"));
  if (guests === undefined) issues.push({ path: "guests", code: "OCCUPANCY_INVALID" });
  else if (guests !== null) query.guests = guests;
  if (rooms === undefined || (rooms !== null && rooms > context.settings.maxRoomsPerHold)) {
    issues.push({ path: "rooms", code: "OCCUPANCY_INVALID" });
  } else if (rooms !== null) query.rooms = rooms;
  if (query.rooms > query.guests) {
    issues.push({ path: "rooms", code: "OCCUPANCY_INVALID" });
    query.rooms = Math.min(DEFAULT_STAY_QUERY.rooms, query.guests);
  }

  const tier = read("tier");
  if (tier !== null) {
    if (isId(tier)) query.tier = tier;
    else issues.push({ path: "tier", code: "VALIDATION_FAILED" });
  }

  return { query, issues };
}

export function writeStayQuery(query: StayQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.stay) {
    params.set("checkIn", query.stay.checkIn);
    params.set("checkOut", query.stay.checkOut);
  }
  params.set("guests", String(query.guests));
  params.set("rooms", String(query.rooms));
  if (query.tier) params.set("tier", query.tier);
  return params;
}

/** `path` is a page without the locale, e.g. "/search" or "/stays/<slug>". */
export function stayHref(path: string, query: StayQuery): string {
  return `${path}?${writeStayQuery(query)}`;
}

/** TheHotel's occupancy for the URL's guests: the site does not ask for children separately. */
export function occupancyOf(query: Pick<StayQuery, "guests" | "rooms">): Occupancy {
  return { adults: query.guests, children: 0, rooms: query.rooms };
}

// null: absent; undefined: present but not a whole number from 1 to 999.
function count(value: string | null): number | null | undefined {
  if (value === null) return null;
  return /^[1-9]\d{0,2}$/.test(value) ? Number(value) : undefined;
}
