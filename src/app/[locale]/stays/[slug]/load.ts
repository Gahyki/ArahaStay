import type { HotelDeps, Stay } from "@gahyki/thehotel";
import { type ErrorCode, isHotelError } from "@gahyki/thehotel/client";
import { getAvailability } from "@gahyki/thehotel/inventory";
import { getPropertyDetail, type PropertyDetail } from "@gahyki/thehotel/search";
import type { RoomUnits } from "@/components/rooms/room-view";
import { occupancyOf, readStayQuery, type StayQuery } from "@/lib/stay-query";

export interface StayPageData {
  now: Date;
  query: StayQuery;
  /** Problems with the URL's stay or guests, for the guest to fix. */
  issues: ErrorCode[];
  detail: PropertyDetail;
  /** The rooms of each room type TheHotel did not offer for the stay, by room type id. */
  units: ReadonlyMap<string, RoomUnits>;
}

const NONE: ReadonlyMap<string, RoomUnits> = new Map();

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
      const detail = await getPropertyDetail(deps, { slug }, options);
      return { now, query, issues, detail, units: query.stay ? await unitsOf(deps, detail, query.stay) : NONE };
    } catch (error) {
      // A stay that turned invalid since the URL was read (midnight in Tokyo): show the property without prices.
      if (!isHotelError(error) || !query.stay || !error.details.issues?.length) throw error;
      issues.push(...error.details.issues.map((issue) => issue.code));
      query = { ...query, stay: null };
      return { now, query, issues, detail: await getPropertyDetail(deps, { slug }), units: NONE };
    }
  } catch (error) {
    if (isHotelError(error) && error.code === "PROPERTY_NOT_FOUND") return null;
    throw error;
  }
}

/**
 * Why a room type is not on sale: no room free, or fewer free than asked for (a one-unit suite as two rooms). Its
 * rooms are the most it has on any night of the stay: a night staff lowered (a unit out of service) is fewer free.
 */
async function unitsOf(deps: HotelDeps, detail: PropertyDetail, stay: Stay): Promise<ReadonlyMap<string, RoomUnits>> {
  const offered = new Set((detail.offers ?? []).map((offer) => offer.roomTypeId));
  const roomTypeIds = detail.roomTypes.map((room) => room.id).filter((id) => !offered.has(id));
  if (roomTypeIds.length === 0) return NONE;
  const availability = await getAvailability(deps, { roomTypeIds, stay });
  return new Map(
    availability.map((entry) => [
      entry.roomTypeId,
      { available: entry.availableRooms, total: Math.max(...entry.nights.map((night) => night.total)) },
    ]),
  );
}
