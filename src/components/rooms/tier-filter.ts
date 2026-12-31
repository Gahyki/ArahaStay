import type { PropertyDetail, TierView } from "@gahyki/thehotel/search";

/**
 * The URL's minimum tier when it is one of this building's own: its page then shows that tier and the ones above.
 * Another building's tier (a search across buildings matches by class) filters nothing here and passes on.
 */
export function ownMinTier(tiers: readonly TierView[], tierId: string | null): TierView | null {
  return tiers.find((tier) => tier.id === tierId) ?? null;
}

/** The room types at `min` or better, in TheHotel's order; all of them without one. */
export function roomTypesFrom<T extends Pick<PropertyDetail, "roomTypes">>(detail: T, min: TierView | null): T {
  return min ? { ...detail, roomTypes: detail.roomTypes.filter((room) => room.tier.rank <= min.rank) } : detail;
}
