import type { Occupancy, Stay } from "@gahyki/thehotel";
import { type SearchTarget, targetHref } from "@/lib/site-mode";
import { type StayQuery, stayHref } from "@/lib/stay-query";

type StayOf = { stay: Stay; occupancy: Occupancy };

const queryOf = ({ stay, occupancy }: StayOf): StayQuery => ({
  stay,
  guests: occupancy.adults + occupancy.children,
  rooms: occupancy.rooms,
  tier: null,
});

/** Step 1 again, with the same dates and guests: the building's rooms, or the search (searchTarget). */
export function searchHrefFor(stay: StayOf, target: SearchTarget): string {
  return targetHref(target, queryOf(stay));
}

/** `target` without a stay. */
export function searchPathOf(target: SearchTarget): string {
  return `${target.path}${target.hash ? `#${target.hash}` : ""}`;
}

/** Step 2 for the same property, dates and guests. */
export function roomsHrefFor(slug: string, stay: StayOf): string {
  return stayHref(`/stays/${encodeURIComponent(slug)}`, queryOf(stay));
}
