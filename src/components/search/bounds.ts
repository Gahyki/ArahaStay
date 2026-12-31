import type { HotelSettings, IsoDate } from "@gahyki/thehotel";
import { todayInZone } from "@gahyki/thehotel/dates";
import { SITE_TIME_ZONE } from "@/i18n/hotel";

export interface SearchBounds {
  /** Today at the buildings (SITE_TIME_ZONE), from the server's clock. */
  today: IsoDate;
  horizonDays: number;
  maxNights: number;
  maxRooms: number;
}

/** What the date picker and the form need from the server, so the browser's clock and zone never matter. */
export function searchBounds(
  now: Date,
  settings: Pick<HotelSettings, "bookingHorizonDays" | "maxStayNights" | "maxRoomsPerHold">,
): SearchBounds {
  return {
    today: todayInZone(now, SITE_TIME_ZONE),
    horizonDays: settings.bookingHorizonDays,
    maxNights: settings.maxStayNights,
    maxRooms: settings.maxRoomsPerHold,
  };
}
