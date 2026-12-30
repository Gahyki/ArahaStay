import { type Locale, localize } from "@gahyki/thehotel/client";
import type { PropertyDetail } from "@gahyki/thehotel/search";

/** Japanese order, largest unit first: 〒904-0116 沖縄県中頭郡北谷町北前0-3-12 (building). */
export function japaneseAddress(address: PropertyDetail["address"]): string {
  const { postalCode, prefecture, municipality, streetAddress, building } = address;
  return `〒${postalCode} ${prefecture}${municipality}${streetAddress}${building ? ` ${building}` : ""}`;
}

export interface TierStep {
  code: string;
  name: string;
  /** The top tier: always Double King. */
  top: boolean;
  /** The first room card of this tier, when the property has one. */
  href: string | null;
}

export function roomAnchor(code: string): string {
  return `room-${code}`;
}

/** Best first, so Double King is on top. */
export function tierLadder(detail: Pick<PropertyDetail, "tiers" | "roomTypes">, locale: Locale): TierStep[] {
  return [...detail.tiers]
    .sort((a, b) => a.rank - b.rank)
    .map((tier) => {
      const room = detail.roomTypes.find((type) => type.tier.id === tier.id);
      return {
        code: tier.code,
        name: localize(tier.name, locale),
        top: tier.kind === "double_king",
        href: room ? `#${roomAnchor(room.code)}` : null,
      };
    });
}
