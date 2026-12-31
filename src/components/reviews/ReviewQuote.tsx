import type { Locale } from "@gahyki/thehotel/client";
import type { ReviewView } from "@gahyki/thehotel/search";
import { hasLocale, useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/Badge";
import { routing } from "@/i18n/routing";
import { excerpt, reviewText } from "./quotes";

type Props = {
  review: ReviewView;
  /** e.g. the property's name on the home page. */
  context?: string;
  /** Only the first sentences that fit a few lines (short quotes under the hero). */
  short?: boolean;
};

// Server component: country names come from the server's Intl data.
export function ReviewQuote({ review, context, short = false }: Props) {
  const locale = useLocale() as Locale;
  const t = useTranslations("search.reviews");
  const shown = reviewText(review, locale);
  const country = review.authorCountry ? countryName(review.authorCountry, locale) : null;
  // The site's own names for its languages, else Intl's for any other a guest wrote in.
  const languageName = (lang: string) =>
    hasLocale(routing.locales, lang) ? t(`languages.${LANGUAGE_KEYS[lang]}`) : displayName(lang, locale, "language");
  return (
    <figure className="flex h-full flex-col gap-3" data-review-id={review.id}>
      <div className="flex items-center gap-2">
        <span className="inline-flex h-7 min-w-9 items-center justify-center rounded-lg bg-lagoon-700 px-1.5 text-sm font-bold text-white tabular-nums">
          {review.rating}
          <span className="sr-only"> {t("outOf")}</span>
        </span>
        {review.source === "sample" && <Badge tone="sand">{t("sampleBadge")}</Badge>}
      </div>
      {/* Short quotes end on a sentence that fits the narrowest card (three across from 768 px); the clamp only stops
          a very long first one. */}
      <blockquote lang={shown.lang} className={`text-ink-900 ${short ? "line-clamp-10" : ""}`}>
        <p>{short ? excerpt(shown.text) : shown.text}</p>
      </blockquote>
      <figcaption className="mt-auto text-sm text-ink-600">
        <span className="font-semibold text-ink-900">{review.authorDisplayName}</span>
        {country && <span> · {country}</span>}
        {context && <span> · {context}</span>}
        {shown.original && (
          <details className="mt-1">
            <summary className="inline-flex min-h-11 cursor-pointer items-center text-lagoon-800 underline-offset-2 hover:underline">
              {t("translated", { language: languageName(shown.original.lang) })} · {t("showOriginal")}
            </summary>
            <p lang={shown.original.lang} className="mt-1 text-ink-900">
              {shown.original.text}
            </p>
          </details>
        )}
      </figcaption>
    </figure>
  );
}

const LANGUAGE_KEYS = { en: "en", ja: "ja", "zh-CN": "zhCN", "zh-TW": "zhTW", ko: "ko" } as const;

function countryName(code: string, locale: Locale): string {
  return displayName(code, locale, "region");
}

function displayName(code: string, locale: Locale, type: "region" | "language"): string {
  try {
    return new Intl.DisplayNames([locale], { type, style: "short" }).of(code) ?? code;
  } catch {
    return code;
  }
}
