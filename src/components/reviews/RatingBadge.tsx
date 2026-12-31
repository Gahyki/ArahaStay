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
        className={`shrink-0 font-display leading-none text-lagoon-800 tabular-nums lining-nums ${large ? "text-5xl" : "text-3xl"}`}
      >
        {view.score}
        <span className="sr-only"> {t("outOf")}</span>
      </span>
      <span className="flex min-w-0 flex-col gap-0.5 text-left leading-tight">
        {view.word && (
          <span className={`text-ink-900 ${large ? "text-base" : "text-sm"} font-medium`}>
            {t(`words.${view.word}`)}
          </span>
        )}
        <span className="text-xs text-ink-600">{t(view.kind, { count: view.count })}</span>
      </span>
    </p>
  );
}
