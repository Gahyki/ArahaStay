import type { Locale } from "@gahyki/thehotel/client";
import type { PropertyDetail } from "@gahyki/thehotel/search";
import { localize } from "@/i18n/hotel";

export interface TierStep {
  code: string;
  name: string;
  /** The property's top tier (rank 0), whatever it is called. */
  top: boolean;
  /** The first room card of this tier, when the property has one. */
  href: string | null;
}

export function roomAnchor(code: string): string {
  return `room-${code}`;
}

/** In TheHotel's order, best first, so the property's top tier is on top. */
export function tierLadder(detail: Pick<PropertyDetail, "tiers" | "roomTypes">, locale: Locale): TierStep[] {
  return detail.tiers.map((tier) => {
    const room = detail.roomTypes.find((type) => type.tier.id === tier.id);
    return {
      code: tier.code,
      name: localize(tier.name, locale),
      top: tier.rank === 0,
      href: room ? `#${roomAnchor(room.code)}` : null,
    };
  });
}
