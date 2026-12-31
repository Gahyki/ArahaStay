import { createI18n, type ErrorCode, type I18nSettings, type LocalizedText } from "@gahyki/thehotel/client";
import { type Locale, routing } from "./routing.ts";

// What TheHotel needs to know about the site's languages, the same on the server (settings.i18n), in the browser and
// in the seed. Plain Node runs the seed, hence the extension on the import above.

/** Where the buildings are, so where the site's dates are: today in the date picker, the URL's stay, the seed's day. */
export const SITE_TIME_ZONE = "Asia/Tokyo";

/** The zone's name next to a time and in TheHotel's policy text ("All times are local time at the property (JST)"). */
const zoneLabels: Record<Locale, string> = {
  en: "JST",
  ja: "日本時間",
  "zh-CN": "日本时间",
  "zh-TW": "日本時間",
  ko: "일본 시간",
};

export const hotelI18nSettings: I18nSettings = {
  locales: routing.locales,
  defaultLocale: routing.defaultLocale,
  // Text missing in Korean comes in English, then Japanese; Chinese readers get Japanese (the default) first, whose
  // place names they read. Each locale's own catalog still comes first: TheHotel ships all five languages.
  fallbacks: { ko: ["en"] },
  messages: Object.fromEntries(
    routing.locales.map((locale) => [locale, { timeZones: { [SITE_TIME_ZONE]: zoneLabels[locale] } }]),
  ),
};

export const hotelI18n = createI18n(hotelI18nSettings);

export function localize(text: LocalizedText, locale: string): string {
  return hotelI18n.localize(text, locale);
}

/** TheHotel's message for an error code, in the site's catalogs. */
export function errorMessage(code: ErrorCode, locale: string): string {
  return hotelI18n.errorMessage(code, locale);
}
