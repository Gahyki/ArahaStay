import type { Locale } from "@gahyki/thehotel/client";
import { getLocale, getTranslations } from "next-intl/server";
import { pickQuotes } from "@/components/reviews/quotes";
import { RatingBadge } from "@/components/reviews/RatingBadge";
import { ReviewQuote } from "@/components/reviews/ReviewQuote";
import { localize } from "@/i18n/hotel";
import { Link } from "@/i18n/navigation";
import { siteModeOf } from "@/lib/site-mode";
import { homeProperties, topReviews } from "./data";

const QUOTES = 3;

// Under the hero: the rating (of every building together, when there are more) and three guest quotes, all from
// stored reviews.
export async function SocialProof() {
  const locale = (await getLocale()) as Locale;
  const t = await getTranslations("home.socialProof");
  const [listing, reviews] = await Promise.all([homeProperties(), topReviews()]);
  if (!listing) return null;
  const { rating, properties } = listing;
  const single = siteModeOf(properties).kind === "single" ? properties[0] : undefined;
  const quotes = pickQuotes(reviews ?? [], locale, QUOTES);
  if (!rating && quotes.length === 0) return null;
  return (
    <div data-social-proof className="flex flex-col gap-5 lg:flex-row lg:items-start lg:gap-8">
      {rating && (
        <div className="flex shrink-0 flex-col gap-1 lg:w-56">
          <RatingBadge rating={rating} size="lg" />
          <p className="phrase text-sm text-ink-600">
            {single ? t("single", { name: localize(single.name, locale) }) : t("across", { count: properties.length })}
          </p>
          {single && (
            <Link
              href={`/stays/${encodeURIComponent(single.slug)}#reviews`}
              className="inline-flex min-h-11 items-center font-semibold text-lagoon-800 underline-offset-2 hover:underline"
            >
              {t("allReviews")}
            </Link>
          )}
        </div>
      )}
      {quotes.length > 0 && (
        <ul
          aria-label={t("quotesLabel")}
          className="relative -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 md:pb-0"
        >
          {quotes.map((review) => (
            <li
              key={review.id}
              className="w-[85%] shrink-0 snap-start rounded-2xl border border-sand-200 bg-white p-4 shadow-soft sm:w-[60%] md:w-auto"
            >
              <ReviewQuote review={review} context={single ? undefined : localize(review.propertyName, locale)} short />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SocialProofSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-5 lg:flex-row lg:gap-8">
      <div className="h-12 w-56 animate-pulse rounded-xl bg-sand-100" />
      <div className="grid flex-1 gap-3 md:grid-cols-3">
        <div className="h-48 animate-pulse rounded-2xl bg-sand-100" />
        <div className="hidden h-48 animate-pulse rounded-2xl bg-sand-100 md:block" />
        <div className="hidden h-48 animate-pulse rounded-2xl bg-sand-100 md:block" />
      </div>
    </div>
  );
}
