import { type Locale, localize, type TierKind } from "@gahyki/thehotel/client";
import type {
  PhotoView,
  PlaceView,
  PropertySearchHit,
  PropertySummary,
  RatingSummary,
  RoomOffer,
} from "@gahyki/thehotel/search";

export interface TierSummary {
  kind: TierKind;
  rank: number;
  name: string;
  /** The lowest tax-inclusive total for the stay in this tier. */
  fromTotalYen: number;
  /** Rooms left, only when every room type of the tier is scarce (offers[].scarce); null otherwise. */
  roomsLeft: number | null;
}

export interface ResultCard {
  slug: string;
  name: string;
  tagline: string;
  place: string[];
  photo: PhotoView | null;
  rating: RatingSummary | null;
  /** The lowest tax-inclusive total for the whole stay. */
  totalYen: number;
  /** Top tier (Double King) first. */
  tiers: TierSummary[];
}

export interface UnavailableCard {
  slug: string;
  name: string;
  place: string[];
}

/** Area first, then region, e.g. ["Chatan", "Okinawa Island"]. */
export function placeNames(area: PlaceView, region: PlaceView, locale: Locale): string[] {
  return [localize(area.name, locale), localize(region.name, locale)];
}

export function tierSummaries(offers: readonly RoomOffer[], locale: Locale): TierSummary[] {
  const byTier = new Map<string, RoomOffer[]>();
  for (const offer of offers) {
    const group = byTier.get(offer.tier.id) ?? [];
    group.push(offer);
    byTier.set(offer.tier.id, group);
  }
  return [...byTier.values()]
    .filter((group) => group.some((offer) => offer.ratePlans.length > 0))
    .map((group) => {
      const [{ tier }] = group as [RoomOffer, ...RoomOffer[]];
      const scarce = group.every((offer) => offer.scarce);
      return {
        kind: tier.kind,
        rank: tier.rank,
        name: localize(tier.name, locale),
        fromTotalYen: lowestTotal(group),
        roomsLeft: scarce ? group.reduce((sum, offer) => sum + offer.availableRooms, 0) : null,
      };
    })
    .sort((a, b) => a.rank - b.rank);
}

function lowestTotal(offers: readonly RoomOffer[]): number {
  return Math.min(...offers.flatMap((offer) => offer.ratePlans.map((plan) => plan.quote.totalYen)));
}

/** Null when no offer has a bookable rate. */
export function resultCard(hit: PropertySearchHit, locale: Locale): ResultCard | null {
  const tiers = tierSummaries(hit.offers, locale);
  if (tiers.length === 0) return null;
  return {
    slug: hit.slug,
    name: localize(hit.name, locale),
    tagline: localize(hit.tagline, locale),
    place: placeNames(hit.area, hit.region, locale),
    photo: hit.photo,
    rating: hit.rating,
    totalYen: lowestTotal(hit.offers),
    tiers,
  };
}

/** Properties in the listing (already filtered by region) with nothing to offer for the stay. */
export function unavailableCards(
  listed: readonly PropertySummary[],
  shown: readonly ResultCard[],
  locale: Locale,
): UnavailableCard[] {
  const available = new Set(shown.map((card) => card.slug));
  return listed
    .filter((property) => !available.has(property.slug))
    .map((property) => ({
      slug: property.slug,
      name: localize(property.name, locale),
      place: placeNames(property.area, property.region, locale),
    }));
}
