import { defineRouting } from "next-intl/routing";

// Japanese unless the NEXT_LOCALE cookie (the last page's language, picked with the switcher or reached by a link) or,
// on a first visit, Accept-Language names another.
export const routing = defineRouting({
  locales: ["en", "zh-CN", "zh-TW", "ja", "ko"],
  defaultLocale: "ja",
  localePrefix: "always",
  localeCookie: { maxAge: 60 * 60 * 24 * 365, path: "/" },
});

export type Locale = (typeof routing.locales)[number];

// Each language is named in its own script so guests can find theirs.
export const localeNames: Record<Locale, string> = {
  en: "English",
  "zh-CN": "简体中文",
  "zh-TW": "繁體中文",
  ja: "日本語",
  ko: "한국어",
};
