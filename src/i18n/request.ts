import { hasLocale } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { SITE_TIME_ZONE } from "./hotel";
import { loadMessages } from "./messages";
import { routing } from "./routing";

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  // The buildings' local time: every date and time on the site is shown in Japan time.
  return { locale, messages: await loadMessages(locale), timeZone: SITE_TIME_ZONE };
});
