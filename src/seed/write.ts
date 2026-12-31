import type { HotelDb } from "@gahyki/thehotel";
import { buildPolicySnapshot } from "@gahyki/thehotel/cancellation";
import { renderPolicyText } from "@gahyki/thehotel/i18n";
import { quoteRatePlan } from "@gahyki/thehotel/pricing";
import {
  findInventoryDrift,
  insertAmenities,
  insertBookingFixture,
  insertInventory,
  insertPropertyContent,
  insertPropertyFixture,
} from "@gahyki/thehotel/testing";
import { hotelI18n } from "../i18n/hotel.ts";
import type { SeedData } from "./build.ts";

/** Writes the seed into an empty database; refuses one that already has properties. */
export async function writeSeed(db: HotelDb, seed: SeedData): Promise<{ nights: number }> {
  const { properties } = await db.orm.public.Property.aggregate((aggregate) => ({ properties: aggregate.count() }));
  if (properties > 0) throw new Error("The database already has properties; seed only an empty one");

  const nights = await db.transaction(async (tx) => {
    for (const fixture of seed.properties) await insertPropertyFixture(tx, fixture);
    await insertAmenities(tx, seed.amenities);
    for (const content of seed.content) await insertPropertyContent(tx, content);
    return insertInventory(tx, seed.inventory);
  });

  // Priced and given their policy text the way the booking flow does, from the rows just written.
  for (const booking of seed.bookings) {
    const fixture = seed.properties.find((entry) => entry.property.id === booking.propertyId);
    const { refundable } = fixture?.ratePlans.find((plan) => plan.id === booking.ratePlanId) ?? {};
    if (!fixture || refundable === undefined) throw new Error(`no rate plan ${booking.ratePlanId}`);
    const { ratePlanId, stay, occupancy } = booking;
    const quote = await quoteRatePlan(db, { ratePlanId, stay, occupancy });
    const snapshot = buildPolicySnapshot({
      refundable,
      policyCode: refundable ? fixture.policy.code : null,
      rules: refundable ? fixture.policy.rules : [],
      checkIn: stay.checkIn,
      checkInTime: fixture.property.checkInTime,
      timezone: fixture.property.timezone,
    });
    await insertBookingFixture(db, {
      ...booking,
      quote,
      policy: { snapshot, text: renderPolicyText(snapshot, booking.guest.locale, hotelI18n) },
    });
  }

  const drift = await findInventoryDrift(db);
  if (drift.length > 0) throw new Error(`Inventory drift on ${drift.length} nights`);
  return { nights };
}
