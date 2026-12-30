import type { Occupancy, Stay } from "@gahyki/thehotel";
import { type StayQuery, stayHref } from "@/lib/stay-query";

type StayOf = { stay: Stay; occupancy: Occupancy };

const queryOf = ({ stay, occupancy }: StayOf): StayQuery => ({
  stay,
  guests: occupancy.adults + occupancy.children,
  rooms: occupancy.rooms,
  tier: null,
});

/** Step 1 again, with the same dates and guests. */
export function searchHrefFor(stay: StayOf): string {
  return stayHref("/search", queryOf(stay));
}

/** Step 2 for the same property, dates and guests. */
export function roomsHrefFor(slug: string, stay: StayOf): string {
  return stayHref(`/stays/${encodeURIComponent(slug)}`, queryOf(stay));
}
