import { listProperties } from "@gahyki/thehotel/search";
import { cache } from "react";
import { MULTI, type SiteMode, siteModeOf } from "@/lib/site-mode";
import { errorCodeOf } from "./error-log";
import { hotel } from "./hotel";

/** One listing per request, shared by the site's mode and the home page's sections. */
export const listing = cache(() => listProperties(hotel));

/**
 * This request's mode (src/lib/site-mode.ts). A failed listing is multi: links lead to the search, whose own read fails
 * the same way and shows the site's error page ([locale]/error.tsx).
 */
export const siteMode = cache(async (): Promise<SiteMode> => {
  try {
    return siteModeOf((await listing()).properties);
  } catch (error) {
    console.error(`site mode: listProperties failed: ${errorCodeOf(error)}`);
    return MULTI;
  }
});
