import type { Occupancy } from "@gahyki/thehotel";
import type { Locale } from "@gahyki/thehotel/client";
import type { PropertyDetail, RoomOffer, RoomTypeView } from "@gahyki/thehotel/search";
import { type SitePhoto, sitePhoto } from "@/components/property/photo";
import { roomAnchor } from "@/components/property/property-view";
import { localize } from "@/i18n/hotel";
import { type RatePlanSummary, ratePlanSummary } from "./rate-plan-view";
import type { StaysTranslator } from "./translator";

export type RoomAvailability =
  | { kind: "no_dates" }
  | { kind: "open"; ratePlans: RatePlanSummary[]; scarcity: string | null }
  /** `fitsWhenFree`: its rooms, all free and no more than asked for, sleep the party, so other dates can help. */
  | { kind: "sold_out"; fitsWhenFree: boolean }
  | { kind: "too_small"; text: string }
  /** Fewer rooms of the kind free than asked for; `action` offers that many when they sleep the party. */
  | { kind: "fewer"; text: string; action: { label: string; href: string } | null; fitsWhenFree: boolean };

/** A room type's rooms for the stay (TheHotel's getAvailability): free on every night, and the most on any night. */
export interface RoomUnits {
  available: number;
  total: number;
}

export interface RoomCardView {
  id: string;
  anchor: string;
  name: string;
  description: string;
  tier: {
    /** The property's top tier (rank 0). */
    top: boolean;
    /** The tier's own name, marked as the top tier on top. */
    badge: string;
  };
  photo: SitePhoto | null;
  /** Each bed kind with its count ("7 double beds"), largest first: shown as Parts. */
  beds: string[];
  // No size: the building does not publish its units' floor areas (src/seed/properties.ts).
  sleeps: string;
  amenities: { code: string; icon: string; name: string }[];
  availability: RoomAvailability;
}

export interface RoomCardContext {
  locale: Locale;
  t: StaysTranslator;
  now: Date;
  /** The guests asked for, or null before dates are chosen (no offers then). */
  occupancy: Occupancy | null;
  /** By room type id, for the rooms TheHotel did not offer; without it they read as sold out. */
  units?: ReadonlyMap<string, RoomUnits>;
  /** The same stay with `rooms` rooms (a path without the locale). */
  roomsHref?: (rooms: number) => string;
}

const BED_KINDS = ["king", "queen", "double", "single", "sofa"] as const;

// Listings (property slug/room type code) that sell either of two units whose beds differ, kept as the one with more
// doubles: 602's four doubles, while 402 has three and a semi-double. Their line holds for both.
export const DOUBLE_OR_SEMI_DOUBLE = new Set(["araha-stay/large-family-suite"]);

/** The property's top tier first, then down the ladder; ties by room code. */
export function roomCards(
  detail: Pick<PropertyDetail, "slug" | "roomTypes" | "offers">,
  context: RoomCardContext,
): RoomCardView[] {
  const offers = new Map((detail.offers ?? []).map((offer) => [offer.roomTypeId, offer]));
  return [...detail.roomTypes]
    .sort((a, b) => a.tier.rank - b.tier.rank || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0))
    .map((room) => roomCard(detail.slug, room, detail.offers === null ? null : (offers.get(room.id) ?? null), context));
}

function roomCard(slug: string, room: RoomTypeView, offer: RoomOffer | null, context: RoomCardContext): RoomCardView {
  const { locale, t } = context;
  const name = localize(room.name, locale);
  const tierName = localize(room.tier.name, locale);
  const top = room.tier.rank === 0;
  const photo = room.photos[0];
  return {
    id: room.id,
    anchor: roomAnchor(room.code),
    name,
    description: localize(room.description, locale),
    tier: { top, badge: top ? t("rooms.topTier", { tier: tierName }) : tierName },
    photo: photo ? sitePhoto(photo, locale) : null,
    beds: DOUBLE_OR_SEMI_DOUBLE.has(`${slug}/${room.code}`)
      ? [t("rooms.beds.doubleOrSemiDouble", { count: room.beds.double })]
      : bedItems(room.beds, t),
    sleeps: t("rooms.sleeps", { count: room.maxGuests }),
    amenities: room.amenities.map((amenity) => ({
      code: amenity.code,
      icon: amenity.icon,
      name: localize(amenity.name, locale),
    })),
    availability: availability(room, offer, context),
  };
}

export function bedItems(beds: RoomTypeView["beds"], t: StaysTranslator): string[] {
  return BED_KINDS.filter((kind) => beds[kind] > 0).map((kind) => t(`rooms.beds.${kind}`, { count: beds[kind] }));
}

/** "Only N left" comes from real inventory only: TheHotel marks an offer scarce at or below its scarcityThreshold. */
export function scarcityText(offer: RoomOffer, t: StaysTranslator): string | null {
  return offer.scarce ? t("rooms.onlyLeft", { count: offer.availableRooms }) : null;
}

function availability(room: RoomTypeView, offer: RoomOffer | null, context: RoomCardContext): RoomAvailability {
  const { occupancy, t } = context;
  if (occupancy === null) return { kind: "no_dates" };
  if (offer) {
    return {
      kind: "open",
      ratePlans: offer.ratePlans.map((plan) => ratePlanSummary(plan, context)),
      scarcity: scarcityText(offer, t),
    };
  }
  // TheHotel offers only rooms that fit: at most maxGuests in each room.
  const guests = occupancy.adults + occupancy.children;
  if (guests > room.maxGuests * occupancy.rooms) {
    return { kind: "too_small", text: t("rooms.tooSmall", { guests }) };
  }
  // A one-unit suite asked for as two rooms is not sold out: say how many there are.
  const units = context.units?.get(room.id);
  const sleeps = (count: number) => guests <= room.maxGuests * count;
  // As many as asked for sleep the party (above), so only fewer rooms in all can fall short.
  const fitsWhenFree = sleeps(units?.total ?? occupancy.rooms);
  if (!units || units.available < 1 || units.available >= occupancy.rooms) return { kind: "sold_out", fitsWhenFree };
  const count = units.available;
  return {
    kind: "fewer",
    text: count < units.total ? t("rooms.onlyFree", { count }) : t("rooms.onlyUnits", { count }),
    action:
      sleeps(count) && context.roomsHref
        ? { label: t("rooms.fewerRooms", { count }), href: context.roomsHref(count) }
        : null,
    fitsWhenFree,
  };
}

export type NoRoomReason = "sold_out" | "too_small" | "fewer";

/**
 * Why nothing is on sale for the chosen stay: fewer rooms would open some, other dates would (sold out), or neither
 * (no room sleeps the party). Null while anything is.
 */
export function noRoomReason(cards: RoomCardView[]): NoRoomReason | null {
  const states = cards.map((card) => card.availability);
  if (states.length === 0 || states.some(({ kind }) => kind === "open" || kind === "no_dates")) return null;
  if (states.some((state) => state.kind === "fewer" && state.action)) return "fewer";
  return states.some((state) => (state.kind === "sold_out" || state.kind === "fewer") && state.fitsWhenFree)
    ? "sold_out"
    : "too_small";
}

export interface SelectablePlan {
  id: string;
  room: string;
  plan: string;
  total: number;
  currency: string;
}

export function selectablePlans(cards: RoomCardView[]): SelectablePlan[] {
  return cards.flatMap((card) =>
    card.availability.kind === "open"
      ? card.availability.ratePlans.map((plan) => ({
          id: plan.id,
          room: card.name,
          plan: plan.name,
          total: plan.total,
          currency: plan.currency,
        }))
      : [],
  );
}

/** The first open room (the best tier on sale) with its first refundable plan, or its cheapest if none is. */
export function defaultPlanId(cards: RoomCardView[]): string | null {
  for (const card of cards) {
    if (card.availability.kind !== "open") continue;
    const plans = card.availability.ratePlans;
    return (plans.find((plan) => plan.refundable) ?? plans[0])?.id ?? null;
  }
  return null;
}
