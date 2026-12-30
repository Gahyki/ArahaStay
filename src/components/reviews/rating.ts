import type { RatingSummary } from "@gahyki/thehotel/search";

export type RatingWord = "exceptional" | "excellent" | "veryGood" | "good";

export interface RatingView {
  /** One decimal, e.g. "9.6" or "10.0". */
  score: string;
  word: RatingWord | null;
  count: number;
  /** "sample" while any counted review is sample content; never "verified" then. */
  kind: "sample" | "verified";
}

const WORDS: [number, RatingWord][] = [
  [9, "exceptional"],
  [8, "excellent"],
  [7, "veryGood"],
  [6, "good"],
];

export function ratingView(rating: RatingSummary): RatingView {
  const score = rating.average.toFixed(1);
  const value = Number(score);
  return {
    score,
    word: WORDS.find(([min]) => value >= min)?.[1] ?? null,
    count: rating.count,
    kind: rating.includesSamples ? "sample" : "verified",
  };
}
