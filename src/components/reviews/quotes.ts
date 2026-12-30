import { type Locale, localize } from "@gahyki/thehotel/client";
import type { ReviewView } from "@gahyki/thehotel/search";

export interface ReviewText {
  text: string;
  /** The language of `text`, for the lang attribute. */
  lang: Locale;
  /** Set when `text` is a translation: the guest's own words and language. */
  original: { text: string; lang: Locale } | null;
}

type Readable = Pick<ReviewView, "locale" | "body" | "bodyTranslations">;

function translation(review: Readable, locale: Locale): string | null {
  const text = review.bodyTranslations ? localize(review.bodyTranslations, locale) : undefined;
  return text?.trim() ? text : null;
}

/** The guest's own words when they wrote in the page's language, else the stored translation, else the original. */
export function reviewText(review: Readable, locale: Locale): ReviewText {
  const own = { text: review.body, lang: review.locale };
  if (review.locale === locale) return { ...own, original: null };
  const translated = translation(review, locale);
  return translated ? { text: translated, lang: locale, original: own } : { ...own, original: null };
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
