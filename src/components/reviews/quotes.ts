import type { Locale } from "@gahyki/thehotel/client";
import type { ReviewView } from "@gahyki/thehotel/search";

export interface ReviewText {
  text: string;
  /** The language of `text`, for the lang attribute. */
  lang: Locale;
  /** Set when `text` is a translation: the guest's own words and language. */
  original: { text: string; lang: Locale } | null;
}

type Readable = Pick<ReviewView, "locale" | "body" | "bodyTranslations">;

// The page's own language only: the site's fallback languages would put other words under this page's lang.
function translation(review: Readable, locale: Locale): string | null {
  const text = review.bodyTranslations?.[locale];
  return text?.trim() ? text : null;
}

/** The guest's own words when they wrote in the page's language, else the stored translation, else the original. */
export function reviewText(review: Readable, locale: Locale): ReviewText {
  const own = { text: review.body, lang: review.locale };
  if (review.locale === locale) return { ...own, original: null };
  const translated = translation(review, locale);
  return translated ? { text: translated, lang: locale, original: own } : { ...own, original: null };
}

const SENTENCE = /[^.!?。！？]+[.!?。！？]*\s*/g;
// Han, kana, Hangul and full-width forms take about twice the width of a Latin letter.
const WIDE = /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/u;
const widthOf = (text: string) => [...text].reduce((sum, char) => sum + (WIDE.test(char) ? 2 : 1), 0);

/** The first whole sentences of `text` that fit about `budget` Latin letters (at least one): no cut mid-word. */
export function excerpt(text: string, budget = 160): string {
  let out = "";
  for (const sentence of text.match(SENTENCE) ?? [text]) {
    if (out && widthOf(out + sentence) > budget) break;
    out += sentence;
  }
  return out.trim();
}

export function readableIn(review: Readable, locale: Locale): boolean {
  return review.locale === locale || translation(review, locale) !== null;
}

// The guests the site most wants to reach: Taiwan, China (and Hong Kong), Korea.
const PRIORITY_COUNTRIES = new Set(["TW", "CN", "HK", "KR"]);

/**
 * Up to `count` quotes readable in the page's language: highest rating first, then guests from Taiwan, China
 * and Korea, then newest; one per country while countries last, never the same guest twice.
 */
export function pickQuotes<T extends ReviewView>(reviews: readonly T[], locale: Locale, count: number): T[] {
  const priority = (review: T) => (PRIORITY_COUNTRIES.has(review.authorCountry ?? "") ? 0 : 1);
  const ranked = reviews
    .filter((review) => readableIn(review, locale))
    .sort(
      (a, b) =>
        b.rating - a.rating ||
        priority(a) - priority(b) ||
        b.publishedAt.getTime() - a.publishedAt.getTime() ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
  const picked: T[] = [];
  const countries = new Set<string>();
  const authors = new Set<string>();
  const take = (review: T) => {
    picked.push(review);
    countries.add(review.authorCountry ?? "");
    authors.add(review.authorDisplayName);
  };
  for (const review of ranked) {
    if (picked.length < count && !countries.has(review.authorCountry ?? "") && !authors.has(review.authorDisplayName))
      take(review);
  }
  for (const review of ranked) {
    if (picked.length < count && !picked.includes(review) && !authors.has(review.authorDisplayName)) take(review);
  }
  return picked;
}
