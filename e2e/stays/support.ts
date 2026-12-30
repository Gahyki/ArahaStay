import type { Stay } from "@gahyki/thehotel";
import type { Locale } from "../support/plan";

export function stayUrl(locale: Locale, slug: string, stay: Stay | null): string {
  return `/${locale}/stays/${slug}${stay ? `?checkIn=${stay.checkIn}&checkOut=${stay.checkOut}` : ""}`;
}
