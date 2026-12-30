import type { IsoDate } from "@gahyki/thehotel";
import { addDays, hotelLocalToInstant } from "@gahyki/thehotel/dates";
import { localize } from "@gahyki/thehotel/i18n";
import {
  type AmenityFixture,
  fixtureId,
  type InventoryRange,
  type PropertyContentFixture,
  type PropertyFixture,
} from "@gahyki/thehotel/testing";
import { type SeedBooking, seedBookings } from "./bookings.ts";
import { amenities, contentBySlug, photoFields, roomAmenityCodes } from "./content.ts";
import { type SeedPlan, SLUGS, seedPlan } from "./plan.ts";
import { demoProperties } from "./properties.ts";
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

const DOUBLE_KING_ROOMS = 2;
const OTHER_ROOMS = 3;

function propertyOf(slug: string): PropertyFixture {
  const fixture = demoProperties.find((entry) => entry.property.slug === slug);
  if (!fixture) throw new Error(`no property ${slug}`);
  return fixture;
}

function roomTypeOf(fixture: PropertyFixture, tierCode: string) {
  const tier = fixture.tiers.find((entry) => entry.code === tierCode);
  const roomType = fixture.roomTypes.find((entry) => entry.tierId === tier?.id);
  if (!roomType) throw new Error(`no ${tierCode} room at ${fixture.property.slug}`);
  return roomType;
}

/** [from, to) split so that the given nights get their own total. */
function ranges(roomTypeId: string, from: IsoDate, to: IsoDate, total: number, special: Map<IsoDate, number>) {
  const result: InventoryRange[] = [];
  let start = from;
  for (const [date, count] of [...special].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (start < date) result.push({ roomTypeId, from: start, to: date, total });
    result.push({ roomTypeId, from: date, to: addDays(date, 1), total: count });
    start = addDays(date, 1);
  }
  if (start < to) result.push({ roomTypeId, from: start, to, total });
  return result;
}

export function buildSeed(today: IsoDate): SeedData {
  const plan = seedPlan(today);
  const arahaDoubleKing = roomTypeOf(propertyOf(SLUGS.arahaBeach), "double_king").id;
  const lastRoomNights = new Map(plan.lastRoom.map((stay) => [stay.checkIn, 1]));

  const inventory = demoProperties.flatMap((fixture) =>
    fixture.roomTypes.flatMap((room) =>
      ranges(
        room.id,
        today,
        plan.inventoryEnd,
        room.tierKind === "double_king" ? DOUBLE_KING_ROOMS : OTHER_ROOMS,
        room.id === arahaDoubleKing ? lastRoomNights : new Map(),
      ),
    ),
  );

  const content = demoProperties.map((fixture, index): PropertyContentFixture => {
    const n = index + 1;
    const slug = fixture.property.slug as keyof typeof contentBySlug;
    const own = contentBySlug[slug];
    const tierCode = (tierId: string) => fixture.tiers.find((tier) => tier.id === tierId)?.code ?? "";
    return {
      propertyId: fixture.property.id,
      amenityCodes: own.amenityCodes,
      roomTypeAmenityCodes: Object.fromEntries(
        fixture.roomTypes.map((room) => [room.id, roomAmenityCodes[tierCode(room.tierId)] ?? []]),
      ),
      photos: [
        ...own.photos.map((id, index) => ({ id: fixtureId("photo", n * 100 + index), ...photoFields(id) })),
        ...fixture.roomTypes.map((room, index) => {
          const id = own.roomPhotos[tierCode(room.tierId)];
          if (!id) throw new Error(`no photo for ${room.code} at ${slug}`);
          return {
            id: fixtureId("photo", n * 100 + 50 + index),
            roomTypeId: room.id,
            sortOrder: 0,
            ...photoFields(id),
          };
        }),
      ],
      reviews: reviewsBySlug[slug].map((review, index) => ({
        id: fixtureId("review", n * 100 + index),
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
      nearby: own.nearby.map((place, index) => ({ ...place, id: fixtureId("nearby", n * 100 + index) })),
    };
  });

  const bookings = seedBookings(plan).map((booking): SeedBookingRow => {
    const fixture = propertyOf(booking.slug);
    const roomType = roomTypeOf(fixture, booking.tier);
    const ratePlan = fixture.ratePlans.find(
      (entry) => entry.roomTypeId === roomType.id && entry.refundable === booking.refundable,
    );
    if (!ratePlan) throw new Error(`no rate plan for ${booking.tier} at ${booking.slug}`);
    return {
      ...booking,
      propertyId: fixture.property.id,
      roomTypeId: roomType.id,
      ratePlanId: ratePlan.id,
      reference: `SEED${String(booking.n).padStart(6, "0")}`,
    };
  });

  return structuredClone({ plan, properties: demoProperties, amenities, content, inventory, bookings });
}
