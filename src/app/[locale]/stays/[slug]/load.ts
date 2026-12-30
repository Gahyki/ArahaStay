import type { HotelDeps } from "@gahyki/thehotel";
import { type ErrorCode, isHotelError } from "@gahyki/thehotel/client";
import { getPropertyDetail, type PropertyDetail } from "@gahyki/thehotel/search";
import { occupancyOf, readStayQuery, type StayQuery } from "@/lib/stay-query";

export interface StayPageData {
  now: Date;
  query: StayQuery;
  /** Problems with the URL's stay or guests, for the guest to fix. */
  issues: ErrorCode[];
  detail: PropertyDetail;
}

/** The property page's data, with the stay and guests from the URL checked on the server's clock; null for an unknown slug. */
export async function loadStayPage(deps: HotelDeps, slug: string, search: string): Promise<StayPageData | null> {
  const now = deps.clock.now();
  const read = readStayQuery(new URLSearchParams(search), { now, settings: deps.settings });
  let query = read.query;
  // A malformed tier in a link shows every room: nothing for the guest to fix.
  const issues = read.issues.filter((issue) => issue.path !== "tier").map((issue) => issue.code);
  try {
    try {
      const options = query.stay ? { stay: query.stay, occupancy: occupancyOf(query) } : {};
      return { now, query, issues, detail: await getPropertyDetail(deps, { slug }, options) };
    } catch (error) {
      // A stay that turned invalid since the URL was read (midnight in Tokyo): show the property without prices.
      if (!isHotelError(error) || !query.stay || !error.details.issues?.length) throw error;
      issues.push(...error.details.issues.map((issue) => issue.code));
      query = { ...query, stay: null };
      return { now, query, issues, detail: await getPropertyDetail(deps, { slug }) };
    }
  } catch (error) {
    if (isHotelError(error) && error.code === "PROPERTY_NOT_FOUND") return null;
    throw error;
  }
}
