import type { Occupancy, Stay } from "@gahyki/thehotel";
import { writeStayQuery } from "@/lib/stay-query";

type StayOf = { stay: Stay; occupancy: Occupancy };

function query({ stay, occupancy }: StayOf): string {
  return writeStayQuery({
    stay,
    guests: occupancy.adults + occupancy.children,
    rooms: occupancy.rooms,
    tier: null,
  }).toString();
}

/** Step 1 again, with the same dates and guests. */
export function searchHrefFor(stay: StayOf): string {
  return `/search?${query(stay)}`;
}

/** Step 2 for the same property, dates and guests. */
export function roomsHrefFor(slug: string, stay: StayOf): string {
  return `/stays/${encodeURIComponent(slug)}?${query(stay)}`;
}
