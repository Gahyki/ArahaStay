import type { IsoDate } from "@gahyki/thehotel";
import { formatHotelDate, type Locale } from "@gahyki/thehotel/client";
import { hotelLocalToInstant, nightsBetween } from "@gahyki/thehotel/dates";
import type { StayQuery } from "@/lib/stay-query";
import type { StaysTranslator } from "./translator";

type Chosen = StayQuery & { stay: NonNullable<StayQuery["stay"]> };

/** "Thu, Dec 31, 2026 – Sat, Jan 2, 2027 · 2 nights · 2 guests · 1 room", dates by TheHotel's JST formatter. */
export function stayText(query: Chosen, locale: Locale, t: StaysTranslator): string {
  const { checkIn, checkOut } = query.stay;
  return t("rooms.stay", {
    checkIn: formatHotelDate(checkIn, locale),
    checkOut: formatHotelDate(checkOut, locale),
    nights: nightsBetween(checkIn, checkOut),
    guests: query.guests,
    rooms: query.rooms,
  });
}

/** Month and day only, for the phone's bottom bar: "Dec 31 – Jan 2". The calendar date is Japan's. */
export function stayShortText(query: Chosen, locale: Locale, t: StaysTranslator): string {
  return t("bar.dates", {
    checkIn: shortDate(query.stay.checkIn, locale),
    checkOut: shortDate(query.stay.checkOut, locale),
  });
}

function shortDate(date: IsoDate, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", timeZone: "Asia/Tokyo" }).format(
    hotelLocalToInstant(date, "12:00"),
  );
}
