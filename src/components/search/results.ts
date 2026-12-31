import type { Locale } from "@gahyki/thehotel/client";
import type {
  PhotoView,
  PlaceView,
  PropertySearchHit,
  PropertySummary,
  RatingSummary,
  RoomOffer,
} from "@gahyki/thehotel/search";
import { localize } from "@/i18n/hotel";

export interface TierSummary {
  code: string;
  /** 0 is the property's top tier. */
  rank: number;
  name: string;
  /** The lowest tax-inclusive total for the stay in this tier, in the card's currency. */
  fromTotal: number;
  /** Rooms left, only when every room type of the tier is scarce (offers[].scarce); null otherwise. */
  roomsLeft: number | null;
}

export interface ResultCard {
  slug: string;
  name: string;
  tagline: string;
  place: Place;
  photo: PhotoView | null;
  rating: RatingSummary | null;
  /** The lowest tax-inclusive total for the whole stay. */
  total: number;
  /** The building's: every amount of the card is in its minor unit. */
  currency: string;
  /** The property's top tier first. */
  tiers: TierSummary[];
}

export type Place = { area: string; region: string };

export interface UnavailableCard {
  slug: string;
  name: string;
  place: Place;
}

/** The area and region in the page's language; `stays.header.place` orders them for that language. */
export function placeOf(area: PlaceView, region: PlaceView, locale: Locale): Place {
  return { area: localize(area.name, locale), region: localize(region.name, locale) };
}

export function tierSummaries(offers: readonly RoomOffer[], locale: Locale): TierSummary[] {
  const byTier = new Map<string, RoomOffer[]>();
  for (const offer of offers) {
    const group = byTier.get(offer.tier.id) ?? [];
    group.push(offer);
    byTier.set(offer.tier.id, group);
  }
  return [...byTier.values()]
    .map((group) => {
      const [{ tier }] = group as [RoomOffer, ...RoomOffer[]];
      const scarce = group.every((offer) => offer.scarce);
      return {
        code: tier.code,
        rank: tier.rank,
        name: localize(tier.name, locale),
        fromTotal: lowestTotal(group),
        roomsLeft: scarce ? group.reduce((sum, offer) => sum + offer.availableRooms, 0) : null,
      };
    })
    .sort((a, b) => a.rank - b.rank);
}

function lowestTotal(offers: readonly RoomOffer[]): number {
  return Math.min(...offers.flatMap((offer) => offer.ratePlans.map((plan) => plan.quote.total)));
}

// TheHotel returns only properties with offers, and only offers with a quoted plan.
export function resultCard(hit: PropertySearchHit, locale: Locale): ResultCard {
  return {
    slug: hit.slug,
    name: localize(hit.name, locale),
    tagline: localize(hit.tagline, locale),
    place: placeOf(hit.area, hit.region, locale),
    photo: hit.photo,
    rating: hit.rating,
    total: hit.fromTotal,
    currency: hit.currency,
    tiers: tierSummaries(hit.offers, locale),
  };
}

/** Listed properties (region already applied) with no room for this search: sold out, or left out by tier or party size. */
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
      place: placeOf(property.area, property.region, locale),
    }));
}
