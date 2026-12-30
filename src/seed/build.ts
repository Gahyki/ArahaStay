import type { IsoDate } from "@gahyki/thehotel";
import { addDays, eachNight, hotelLocalToInstant } from "@gahyki/thehotel/dates";
import { localize } from "@gahyki/thehotel/i18n";
import {
  type AmenityFixture,
  fixtureId,
  type InventoryRange,
  type PropertyContentFixture,
  type PropertyFixture,
  type RateDayFixture,
} from "@gahyki/thehotel/testing";
import { type SeedBooking, seedBookings } from "./bookings.ts";
import { amenities, contentBySlug, photoFields, roomAmenityCodes } from "./content.ts";
import { type SeedPlan, SLUGS, seedPlan } from "./plan.ts";
import { building, roomOf, TIERS, type TierCode, UNITS } from "./properties.ts";
import { rateBeforeTax, SITE_PRICES, seasonOf } from "./rates.ts";
import { reviewsBySlug } from "./reviews.ts";

// Everything `npm run seed` writes, as plain data built from today alone.

export interface SeedBookingRow extends SeedBooking {
  propertyId: string;
  roomTypeId: string;
  ratePlanId: string;
  reference: string;
}

export interface SeedData {
  plan: SeedPlan;
  properties: PropertyFixture[];
  amenities: AmenityFixture[];
  content: PropertyContentFixture[];
  inventory: InventoryRange[];
  bookings: SeedBookingRow[];
}

/** The off and top season nights of [from, to); the plans' own rate is the shoulder season's. */
function rateDays(from: IsoDate, to: IsoDate): RateDayFixture[] {
  return eachNight({ checkIn: from, checkOut: to }).flatMap((date) => {
    const season = seasonOf(date);
    if (season === "shoulder") return [];
    return TIERS.map(({ code }) => ({
      ratePlanId: roomOf(code).ratePlan.id,
      date,
      nightlyRateYen: rateBeforeTax(SITE_PRICES[code][season]),
    }));
  });
}

export function buildSeed(today: IsoDate): SeedData {
  const plan = seedPlan(today);
  const slug = SLUGS.arahaStay;
  const own = contentBySlug[slug];
  const tierCode = (tierId: string) => building.tiers.find((tier) => tier.id === tierId)?.code as TierCode;

  const inventory = building.roomTypes.map(
    (room): InventoryRange => ({
      roomTypeId: room.id,
      from: today,
      to: plan.inventoryEnd,
      total: UNITS[tierCode(room.tierId)],
    }),
  );

  const content: PropertyContentFixture = {
    propertyId: building.property.id,
    amenityCodes: own.amenityCodes,
    roomTypeAmenityCodes: Object.fromEntries(
      building.roomTypes.map((room) => [room.id, roomAmenityCodes[tierCode(room.tierId)]]),
    ),
    photos: [
      ...own.photos.map((id, index) => ({ id: fixtureId("photo", 100 + index), ...photoFields(id) })),
      ...building.roomTypes.map((room, index) => {
        const id = own.roomPhotos[tierCode(room.tierId)];
        if (!id) throw new Error(`no photo for ${room.code}`);
        return { id: fixtureId("photo", 150 + index), roomTypeId: room.id, sortOrder: 0, ...photoFields(id) };
      }),
    ],
    reviews: reviewsBySlug[slug].map((review, index) => ({
      id: fixtureId("review", 100 + index),
      source: "sample",
      rating: review.rating,
      locale: review.locale,
      body: localize(review.text, review.locale),
      bodyTranslations: review.text,
      authorDisplayName: review.author,
      authorCountry: review.country,
      stayedOn: addDays(today, -(review.daysAgo + 5)),
      publishedAt: hotelLocalToInstant(addDays(today, -review.daysAgo), "12:00"),
    })),
    nearby: own.nearby.map((place, index) => ({ ...place, id: fixtureId("nearby", 100 + index) })),
    rateDays: rateDays(today, plan.inventoryEnd),
  };

  const bookings = seedBookings(plan).map((booking): SeedBookingRow => {
    const { roomType, ratePlan } = roomOf(booking.tier);
    return {
      ...booking,
      propertyId: building.property.id,
      roomTypeId: roomType.id,
      ratePlanId: ratePlan.id,
      reference: `SEED${String(booking.n).padStart(6, "0")}`,
    };
  });

  return structuredClone({ plan, properties: [building], amenities, content: [content], inventory, bookings });
}
