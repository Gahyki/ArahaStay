import type { LocalizedText } from "@gahyki/thehotel";

/** One text in English, Japanese, Simplified Chinese, Traditional Chinese and Korean, in that order. */
export const t = (en: string, ja: string, zhCN: string, zhTW: string, ko: string): LocalizedText => ({
  en,
  ja,
  "zh-CN": zhCN,
  "zh-TW": zhTW,
  ko,
});
