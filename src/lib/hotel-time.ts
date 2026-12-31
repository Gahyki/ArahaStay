import { formatDateTime, formatTime } from "@gahyki/thehotel/client";
import { hotelI18n } from "../i18n/hotel.ts";

// Times at the building, written as TheHotel's policy text writes them (Intl, in the guest's language), with the
// zone's label after them, so a guest abroad never reads them in their own zone.

/** "JST", "日本時間": the site's label for the zone, else Intl's name for it. */
export function zoneLabel(timeZone: string, locale: string, at: Date = new Date()): string {
  return hotelI18n.timeZoneLabel(timeZone, locale, at);
}

/** A wall time at the building: "3:00 PM JST", "15:00 日本時間". */
export function formatZonedTime(time: string, timeZone: string, locale: string): string {
  return `${formatTime(time, locale)} ${zoneLabel(timeZone, locale)}`;
}

/** An instant as the date and time at the building: "Tue, Feb 15, 2028, 12:00 AM JST". */
export function formatZonedDateTime(instant: Date, timeZone: string, locale: string): string {
  return `${formatDateTime(instant, timeZone, locale)} ${zoneLabel(timeZone, locale, instant)}`;
}
