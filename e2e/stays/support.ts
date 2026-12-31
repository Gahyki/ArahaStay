import type { Stay } from "@gahyki/thehotel";
import type { Locale } from "../support/plan";

export function stayUrl(locale: Locale, slug: string, stay: Stay | null): string {
  return `/${locale}/stays/${slug}${stay ? `?checkIn=${stay.checkIn}&checkOut=${stay.checkOut}` : ""}`;
}

/**
 * What choosing a room never shows, on a building's page or (with more buildings) in /search: the neighborhood (place
 * list, map, photos) and the reviews and ratings.
 */
export const LOCATION_AND_REVIEWS = [
  "#location-title",
  "#reviews",
  "#reviews-title",
  "[data-places]",
  "[data-map-state]",
  "[data-place-photos]",
  "[data-review-id]",
  "[data-rating-kind]",
].join(", ");
