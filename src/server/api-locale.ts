import { hotelI18n } from "@/i18n/hotel";

/**
 * The language TheHotel answers an API request in, with the site's catalogs: ?locale= when it is one of the site's,
 * else Accept-Language, else Japanese. The route's own error answers use it too.
 */
export function apiLocale(request: Request): string {
  const url = new URL(request.url);
  return hotelI18n.match(url.searchParams.get("locale")) ?? hotelI18n.negotiate(request.headers.get("accept-language"));
}
