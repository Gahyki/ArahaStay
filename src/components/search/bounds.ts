import type { HotelSettings, IsoDate } from "@gahyki/thehotel";
import { todayInHotelZone } from "@gahyki/thehotel/dates";

export interface SearchBounds {
  /** Today in Asia/Tokyo, from the server's clock. */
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
    today: todayInHotelZone(now),
    horizonDays: settings.bookingHorizonDays,
    maxNights: settings.maxStayNights,
    maxRooms: settings.maxRoomsPerHold,
  };
}
