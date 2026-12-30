import { ERROR_CODES, type ErrorCode, type Locale } from "@gahyki/thehotel";
import { errorMessage } from "@gahyki/thehotel/i18n";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { param } from "@/lib/stay-query";

export type SearchParams = Record<string, string | string[] | undefined>;

export const one = (params: SearchParams, name: string): string => param(params, name) ?? "";

export function pageLocale(locale: string): Locale {
  if (!hasLocale(routing.locales, locale)) notFound();
  return locale;
}

/** A HotelError code from a redirect, in the page's language; unknown codes are ignored. */
export function errorText(code: string, locale: Locale): string | null {
  return (ERROR_CODES as readonly string[]).includes(code) ? errorMessage(code as ErrorCode, locale) : null;
}
