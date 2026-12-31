import type { IsoDate } from "@gahyki/thehotel";
import { formatDate, type Locale } from "@gahyki/thehotel/client";
import { nightsBetween } from "@gahyki/thehotel/dates";
import type { StayQuery } from "@/lib/stay-query";
import type { StaysTranslator } from "./translator";

type Chosen = StayQuery & { stay: NonNullable<StayQuery["stay"]> };

/**
 * The values of rooms.stay, "Thu, Dec 31, 2026 – Sat, Jan 2, 2027 · 2 nights · 2 guests · 1 room", dates by TheHotel's
 * formatDate; its <date> tags mark each date and its <part> tags each count with its counter, which the page keeps on
 * one line each ("2泊", never "2 / 泊").
 */
export function stayValues(query: Chosen, locale: Locale) {
  const { checkIn, checkOut } = query.stay;
  return {
    checkIn: formatDate(checkIn, locale),
    checkOut: formatDate(checkOut, locale),
    nights: nightsBetween(checkIn, checkOut),
    guests: query.guests,
    rooms: query.rooms,
  };
}

/** Month and day only, for the phone's bottom bar: "Dec 31 – Jan 2". Calendar dates at the building. */
export function stayShortText(query: Chosen, locale: Locale, t: StaysTranslator): string {
  return t("bar.dates", {
    checkIn: shortDate(query.stay.checkIn, locale),
    checkOut: shortDate(query.stay.checkOut, locale),
  });
}

function shortDate(date: IsoDate, locale: Locale): string {
  // No zone involved: UTC midnight of the date, formatted in UTC, so no zone can shift it.
  return new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );
}
