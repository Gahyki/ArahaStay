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
  /** Only the first sentences that fit a few lines, set large and centered (the home page's quotes). */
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
    <figure
      className={`flex h-full flex-col gap-4 ${short ? "items-center justify-center text-center" : ""}`}
      data-review-id={review.id}
    >
      <div className="flex items-center gap-3">
        <span className="font-display text-xl leading-none text-lagoon-800 tabular-nums lining-nums">
          {review.rating}
          <span className="sr-only"> {t("outOf")}</span>
        </span>
        {review.source === "sample" && <Badge tone="sand">{t("sampleBadge")}</Badge>}
      </div>
      {/* Short quotes end on a sentence that fits a phone's slide; the clamp only stops a very long first one. */}
      <blockquote
        lang={shown.lang}
        className={
          short
            ? "lede line-clamp-10 max-w-2xl font-display text-[1.375rem] leading-snug text-ink-900 cjk:font-text cjk:text-[1.0625rem] cjk:leading-loose md:text-[1.625rem] md:cjk:text-[1.1875rem]"
            : "text-ink-900"
        }
      >
        <p>{short ? excerpt(shown.text) : shown.text}</p>
      </blockquote>
      <figcaption className={`text-xs tracking-wide text-ink-600 ${short ? "" : "mt-auto"}`}>
        <span className="text-ink-900">{review.authorDisplayName}</span>
        {country && <span> · {country}</span>}
        {context && <span> · {context}</span>}
        {shown.original && (
          <details className="mt-1">
            <summary className="inline-flex min-h-11 cursor-pointer items-center text-lagoon-800 underline decoration-lagoon-300 underline-offset-4 hover:decoration-current">
              {t("translated", { language: languageName(shown.original.lang) })} · {t("showOriginal")}
            </summary>
            <p lang={shown.original.lang} className="mt-1 text-sm tracking-normal text-ink-900">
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
