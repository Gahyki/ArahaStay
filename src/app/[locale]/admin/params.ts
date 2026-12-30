import { ERROR_CODES, type ErrorCode, type Locale } from "@gahyki/thehotel";
import { errorMessage } from "@gahyki/thehotel/i18n";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";

export type SearchParams = Record<string, string | string[] | undefined>;

export const one = (params: SearchParams, name: string): string => {
  const value = params[name];
  return typeof value === "string" ? value : "";
};

export function pageLocale(locale: string): Locale {
  if (!hasLocale(routing.locales, locale)) notFound();
  return locale;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: string) => UUID.test(value);

/** A HotelError code from a redirect, in the page's language; unknown codes are ignored. */
export function errorText(code: string, locale: Locale): string | null {
  return (ERROR_CODES as readonly string[]).includes(code) ? errorMessage(code as ErrorCode, locale) : null;
}
