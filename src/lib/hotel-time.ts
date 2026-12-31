import { addDays, instantToLocal } from "@gahyki/thehotel/dates";
import { hotelI18n } from "../i18n/hotel.ts";

// Times at the building, written as TheHotel's policy text writes them (the site's 24-hour clock, in the guest's
// language), with the zone's label after them, so a guest abroad never reads them in their own zone.

/** "JST", "日本時間": the site's label for the zone, else Intl's name for it. */
export function zoneLabel(timeZone: string, locale: string, at: Date = new Date()): string {
  return hotelI18n.timeZoneLabel(timeZone, locale, at);
}

/** A wall time at the building and its zone apart, for sentences that put the zone last: "15:00から（日本時間）". */
export function zonedTimeParts(time: string, timeZone: string, locale: string): { time: string; zone: string } {
  return { time: hotelI18n.formatTime(time, locale), zone: zoneLabel(timeZone, locale) };
}

/** A wall time at the building: "15:00 JST", "15:00 日本時間". */
export function formatZonedTime(time: string, timeZone: string, locale: string): string {
  const parts = zonedTimeParts(time, timeZone, locale);
  return `${parts.time} ${parts.zone}`;
}

/** An instant as the date and time at the building: "Tue, Feb 15, 2028, 00:00 JST". */
export function formatZonedDateTime(instant: Date, timeZone: string, locale: string): string {
  return `${hotelI18n.formatDateTime(instant, timeZone, locale)} ${zoneLabel(timeZone, locale, instant)}`;
}

/**
 * A free-cancellation deadline in the words of a short line: at midnight at the building (the 14th day before
 * check-in) it is the day before, the last free one ({ date, zone }: "Sun, Feb 28, 2027", "JST"), since guests read
 * "until Mar 1" as "through Mar 1"; at any other time, its date and time ({ deadline }).
 */
export function freeUntilValues(
  deadline: Date,
  timeZone: string,
  locale: string,
): { key: "freeThrough"; values: { date: string; zone: string } } | { key: "freeUntil"; values: { deadline: string } } {
  const { date, time } = instantToLocal(deadline, timeZone);
  if (time !== "00:00")
    return { key: "freeUntil", values: { deadline: formatZonedDateTime(deadline, timeZone, locale) } };
  return {
    key: "freeThrough",
    values: { date: hotelI18n.formatDate(addDays(date, -1), locale), zone: zoneLabel(timeZone, locale, deadline) },
  };
}
