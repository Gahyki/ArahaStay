import type { LocalizedText } from "@gahyki/thehotel";
import type { Locale } from "@gahyki/thehotel/client";
import { getLocale, getTranslations } from "next-intl/server";
import { pickQuotes } from "@/components/reviews/quotes";
import { RatingBadge } from "@/components/reviews/RatingBadge";
import { ReviewQuote } from "@/components/reviews/ReviewQuote";
import { Container } from "@/components/ui/Container";
import { Slides } from "@/components/ui/Slides";
import { localize } from "@/i18n/hotel";
import { Link } from "@/i18n/navigation";
import { siteModeOf } from "@/lib/site-mode";
import { homeProperties, topReviews } from "./data";

const QUOTES = 3;
const SPACE = "pt-28 md:pt-40";
const COLUMN = "mx-auto flex max-w-3xl flex-col items-center gap-10 md:gap-12";

// After the rooms (or the buildings): the rating (of every building together, when there are more) and three guest
// quotes, one at a time, all from stored reviews; with one building, a link to all of its reviews.
export async function SocialProof() {
  const locale = (await getLocale()) as Locale;
  const t = await getTranslations("home.socialProof");
  const [listing, reviews] = await Promise.all([homeProperties(), topReviews()]);
  if (!listing) return null;
  const { rating, properties } = listing;
  const single = siteModeOf(properties).kind === "single" ? properties[0] : undefined;
  const quotes = pickQuotes(reviews ?? [], locale, QUOTES);
  if (!rating && quotes.length === 0) return null;
  // With more buildings, each review says which one it is about.
  const context = (name: LocalizedText) => (single ? undefined : localize(name, locale));
  return (
    <section aria-labelledby="reviews-title" data-social-proof className={SPACE}>
      <h2 id="reviews-title" className="sr-only">
        {t("title")}
      </h2>
      <Container>
        <div className={COLUMN}>
          {rating && (
            <div className="flex flex-col items-center gap-3">
              <RatingBadge rating={rating} size="lg" />
              <p className="eyebrow phrase text-center text-ink-600">
                {single
                  ? t("single", { name: localize(single.name, locale) })
                  : t("across", { count: properties.length })}
              </p>
            </div>
          )}
          {quotes.length > 0 && (
            <div className="w-full">
              <Slides
                label={t("quotesLabel")}
                previous={t("previous")}
                next={t("next")}
                items={quotes.map((review) => ({
                  id: review.id,
                  node: <ReviewQuote review={review} context={context(review.propertyName)} short />,
                }))}
              />
            </div>
          )}
          {single && (
            <Link
              href={`/stays/${encodeURIComponent(single.slug)}#reviews`}
              className="inline-flex min-h-11 items-center text-sm text-lagoon-800 underline decoration-lagoon-300 underline-offset-4 hover:decoration-current"
            >
              {t("allReviews")}
            </Link>
          )}
        </div>
      </Container>
    </section>
  );
}

// About the rating's and the quotes' own heights, so the neighborhood below barely moves when they stream in.
export function SocialProofSkeleton() {
  return (
    <div aria-hidden="true" className={SPACE}>
      <Container>
        <div className={COLUMN}>
          <div className="h-19 w-56 animate-pulse rounded bg-sand-100" />
          <div className="h-80 w-full animate-pulse rounded bg-sand-100 md:h-72" />
        </div>
      </Container>
    </div>
  );
}
