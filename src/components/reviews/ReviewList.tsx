import type { RatingSummary, ReviewView } from "@gahyki/thehotel/search";
import { useTranslations } from "next-intl";
import { RatingBadge } from "./RatingBadge";
import { ReviewQuote } from "./ReviewQuote";

type Props = {
  /** listReviews(hotel, propertyId, { order }) */
  reviews: readonly ReviewView[];
  /** The property's rating (getPropertyDetail().rating), shown above the reviews. */
  rating?: RatingSummary | null;
  /** The list's heading id, when the host page labels the section with its own heading. */
  labelledBy?: string;
};

// Server component. Each review in the page's language when TheHotel stored a translation, the original a tap away.
export function ReviewList({ reviews, rating = null, labelledBy }: Props) {
  const t = useTranslations("search.reviews");
  const samples = reviews.some((review) => review.source === "sample");
  return (
    <div className="flex flex-col gap-6">
      <RatingBadge rating={rating} size="lg" />
      {reviews.length === 0 ? (
        <p className="text-ink-600">{t("none")}</p>
      ) : (
        <ul aria-labelledby={labelledBy} className="grid gap-4 md:grid-cols-2">
          {reviews.map((review) => (
            <li key={review.id} className="rounded-2xl border border-sand-200 bg-white p-5 shadow-soft">
              <ReviewQuote review={review} />
            </li>
          ))}
        </ul>
      )}
      {samples && <p className="text-sm text-ink-600">{t("sampleNote")}</p>}
    </div>
  );
}
