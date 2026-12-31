import type { Stay } from "@gahyki/thehotel";
import type { Locale } from "../support/plan";

export function stayUrl(locale: Locale, slug: string, stay: Stay | null): string {
  return `/${locale}/stays/${slug}${stay ? `?checkIn=${stay.checkIn}&checkOut=${stay.checkOut}` : ""}`;
}

/** What a building's page never shows: the neighborhood (place list, map, photos) and the reviews and ratings. */
export const NOT_ON_ROOM_PAGE = [
  "#location-title",
  "#reviews",
  "#reviews-title",
  "[data-places]",
  "[data-map-state]",
  "[data-place-photos]",
  "[data-review-id]",
  "[data-rating-kind]",
].join(", ");
