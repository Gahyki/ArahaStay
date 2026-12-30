import { isLocale, type Locale, negotiateLocale } from "@gahyki/thehotel/i18n";
import { routing } from "@/i18n/routing";

/** ?locale=, else Accept-Language, else the site's default, set on the URL TheHotel reads (its fallback is English). */
export function withApiLocale(request: Request): { request: Request; locale: Locale } {
  const url = new URL(request.url);
  const asked = url.searchParams.get("locale");
  if (isLocale(asked)) return { request, locale: asked };
  const locale = negotiateLocale(request.headers.get("accept-language"), routing.defaultLocale);
  url.searchParams.set("locale", locale);
  return { request: new Request(url, request), locale };
}
