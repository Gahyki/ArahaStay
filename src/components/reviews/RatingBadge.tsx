import type { RatingSummary } from "@gahyki/thehotel/search";
import { useTranslations } from "next-intl";
import { ratingView } from "./rating";

type Props = {
  /** From stored reviews (listProperties, searchProperties, getPropertyDetail); nothing shows when null. */
  rating: RatingSummary | null;
  size?: "md" | "lg";
};

// "9.6 Exceptional · 15 sample reviews": the label says "sample" while any counted review is sample content.
export function RatingBadge({ rating, size = "md" }: Props) {
  const t = useTranslations("search.rating");
  if (!rating || rating.count === 0) return null;
  const view = ratingView(rating);
  const large = size === "lg";
  return (
    <p className="flex items-center gap-3" data-rating-kind={view.kind}>
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-xl rounded-bl-none bg-lagoon-700 font-bold text-white tabular-nums ${large ? "h-12 min-w-14 px-2 text-2xl" : "h-9 min-w-11 px-1.5 text-lg"}`}
      >
        {view.score}
        <span className="sr-only"> {t("outOf")}</span>
      </span>
      <span className="flex min-w-0 flex-col leading-tight">
        {view.word && (
          <span className={`font-bold text-ink-900 ${large ? "text-lg" : "text-base"}`}>{t(`words.${view.word}`)}</span>
        )}
        <span className="text-sm text-ink-600">{t(view.kind, { count: view.count })}</span>
      </span>
    </p>
  );
}
