import { formatDate, formatDateParts, type IsoDate, type Locale } from "@gahyki/thehotel/client";

/**
 * A date as formatDate writes it, cut where a line may break: before a weekday that comes last, with the bracket or
 * space before it ("2027年3月10日" "周三", "2027年3月10日" "(水)", "2027년 3월 10일" " (수)"). A date whose weekday comes
 * first ("Wed, Mar 10, 2027") stays whole and wraps at its own spaces.
 */
export function dateLines(date: IsoDate, locale: Locale): [string] | [string, string] {
  const parts = formatDateParts(date, locale);
  const text = (from: number, to?: number) =>
    parts
      .slice(from, to)
      .map((part) => part.value)
      .join("");
  const weekday = parts.findIndex((part) => part.type === "weekday");
  if (weekday <= 0) return [text(0)];
  const before = text(0, weekday);
  const cut = before.search(/\s*[（(]?$/);
  return [before.slice(0, cut), before.slice(cut) + text(weekday)];
}

/** formatDate's text without the year, "Mon, Feb 15" (en), "2月15日(月)" (ja): one line in a phone's date cell. */
export function dateWithoutYear(date: IsoDate, locale: Locale): string {
  return formatDate(date, locale, { year: undefined });
}
