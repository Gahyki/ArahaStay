import {
  type CatalogOverride,
  createI18n,
  type ErrorCode,
  type I18nSettings,
  type LocalizedText,
} from "@gahyki/thehotel/client";
import { type Locale, routing } from "./routing.ts";

// What TheHotel needs to know about the site's languages, the same on the server (settings.i18n), in the browser and
// in the seed. Plain Node runs the seed, hence the extension on the import above.

/** Where the buildings are, so where the site's dates are: today in the date picker, the URL's stay, the seed's day. */
export const SITE_TIME_ZONE = "Asia/Tokyo";

/** The zone's name after a time, after each deadline of TheHotel's policy text and in its last line. */
const zoneLabels: Record<Locale, string> = {
  en: "JST",
  ja: "日本時間",
  "zh-CN": "日本时间",
  "zh-TW": "日本時間",
  ko: "일본 시간",
};

/**
 * The site's own wording where TheHotel's catalogs speak of any property ("local time at the property"): the
 * buildings are all in Japan, so the policy text and the past-date error say so. Each deadline and the check-in time
 * carry the zone's label ({zone}). A deadline is free "before" it and charged "from" it, so nobody reads "until 1
 * March" as "through 1 March" (cancelling at the deadline itself is still free, as TheHotel counts it).
 */
const siteMessages: Record<Locale, CatalogOverride> = {
  en: {
    errors: { STAY_IN_PAST: "Check-in cannot be in the past. You can book from today (Japan time)." },
    policy: {
      free: "Free cancellation before {until} {zone}.",
      charge: "Before {until} {zone}, cancelling costs {percent} of the total price.",
      between: "Between {from} {zone} and {until} {zone}, cancelling costs {percent} of the total price.",
      after: "From {from} {zone}, cancelling or not showing up costs 100% of the total price.",
      footer: "All times are Japan Standard Time (JST). Check-in is {checkIn} {zone}.",
    },
  },
  ja: {
    errors: { STAY_IN_PAST: "チェックイン日に過去の日付は指定できません。本日（日本時間）以降を選択してください。" },
    policy: {
      free: "{until} {zone}より前であれば、無料でキャンセルできます。",
      charge: "{until} {zone}より前のキャンセル料は、合計金額の{percent}です。",
      between: "{from} {zone}以降、{until} {zone}より前のキャンセル料は、合計金額の{percent}です。",
      after: "{from} {zone}以降のキャンセル、および無断不泊（ノーショー）の場合は、合計金額の100%を申し受けます。",
      footer: "時刻はすべて日本時間（JST）です。チェックインは{checkIn} {zone}です。",
    },
  },
  "zh-CN": {
    errors: { STAY_IN_PAST: "入住日期不能早于今天（日本时间），请重新选择。" },
    policy: {
      free: "{until} {zone}之前可免费取消。",
      charge: "{until} {zone}之前取消，将收取总价的{percent}。",
      between: "{from} {zone}起至{until} {zone}之前取消，将收取总价的{percent}。",
      after: "{from} {zone}起取消或未入住，将收取总价的100%。",
      footer: "以上时间均为日本标准时间（JST）。入住时间为{checkIn} {zone}。",
    },
  },
  "zh-TW": {
    errors: { STAY_IN_PAST: "入住日期不能早於今天（日本時間），請重新選擇。" },
    policy: {
      free: "{until} {zone}之前可免費取消。",
      charge: "{until} {zone}之前取消，將收取總價的{percent}。",
      between: "{from} {zone}起至{until} {zone}之前取消，將收取總價的{percent}。",
      after: "{from} {zone}起取消或未入住，將收取總價的100%。",
      footer: "以上時間均為日本標準時間（JST）。入住時間為{checkIn} {zone}。",
    },
  },
  ko: {
    errors: { STAY_IN_PAST: "체크인 날짜는 과거일 수 없습니다. 오늘(일본 시간)부터 예약할 수 있습니다." },
    policy: {
      free: "{until} {zone} 전까지는 무료로 취소할 수 있습니다.",
      charge: "{until} {zone} 전에 취소하면 총 금액의 {percent}가 부과됩니다.",
      between: "{from} {zone}부터 {until} {zone} 전까지 취소하면 총 금액의 {percent}가 부과됩니다.",
      after: "{from} {zone}부터 취소하거나 노쇼(No-show)인 경우 총 금액의 100%가 부과됩니다.",
      footer: "모든 시간은 일본 표준시(JST) 기준입니다. 체크인은 {checkIn} {zone}입니다.",
    },
  },
};

export const hotelI18nSettings: I18nSettings = {
  locales: routing.locales,
  defaultLocale: routing.defaultLocale,
  // Text missing in Korean comes in English, then Japanese; Chinese readers get Japanese (the default) first, whose
  // place names they read. Each locale's own catalog still comes first: TheHotel ships all five languages.
  fallbacks: { ko: ["en"] },
  messages: Object.fromEntries(
    routing.locales.map((locale) => [
      locale,
      { ...siteMessages[locale], timeZones: { [SITE_TIME_ZONE]: zoneLabels[locale] } },
    ]),
  ),
  // The 24-hour clock in every language, as Japanese hotels state times: "15:00", "00:00", never "3:00 PM". Only the
  // time: dates are TheHotel's own (formatDate), which the pages call directly.
  dateTime: { time: { hour: "2-digit", hourCycle: "h23" } },
};

export const hotelI18n = createI18n(hotelI18nSettings);

export function localize(text: LocalizedText, locale: string): string {
  return hotelI18n.localize(text, locale);
}

/** TheHotel's message for an error code, in the site's catalogs. */
export function errorMessage(code: ErrorCode, locale: string): string {
  return hotelI18n.errorMessage(code, locale);
}
