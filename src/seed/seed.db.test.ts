import { createHotelDeps, type HotelDeps, type IsoDate, type Stay } from "@gahyki/thehotel";
import { freeCancellationDeadline } from "@gahyki/thehotel/cancellation";
import { addDays, localToInstant } from "@gahyki/thehotel/dates";
import { renderPolicyText } from "@gahyki/thehotel/i18n";
import { getPropertyDetail, listProperties, searchProperties } from "@gahyki/thehotel/search";
import { createTestClock, findInventoryDrift } from "@gahyki/thehotel/testing";
import { describeDb } from "@gahyki/thehotel/testing/vitest";
import { beforeAll, expect, it } from "vitest";
import { hotelI18n, SITE_TIME_ZONE } from "../i18n/hotel.ts";
import { formatZonedDateTime } from "../lib/hotel-time.ts";
import { SITE_SETTINGS } from "../server/settings.ts";
import { buildSeed } from "./build.ts";
import { SLUGS } from "./plan.ts";
import { roomOf } from "./properties.ts";
import { writeSeed } from "./write.ts";

const TODAY = "2026-12-30" as IsoDate;
const seed = buildSeed(TODAY);
const { plan } = seed;
const couple = { adults: 2, children: 0, rooms: 1 };
const slug = SLUGS.arahaStay;
const nightOf = (date: string): Stay => ({ checkIn: date as IsoDate, checkOut: addDays(date as IsoDate, 1) });

describeDb("the seed", (database) => {
  let deps: HotelDeps;
  const offers = async (stay: Stay, occupancy = couple) =>
    (await getPropertyDetail(deps, { slug }, { stay, occupancy })).offers ?? [];
  const left = async (stay: Stay) =>
    Object.fromEntries((await offers(stay)).map((offer) => [offer.tier.code, offer.availableRooms]));

  beforeAll(async () => {
    await writeSeed(database().db, seed);
    const clock = createTestClock(localToInstant(TODAY, "09:00", SITE_TIME_ZONE));
    deps = createHotelDeps({ db: database().db, clock, settings: SITE_SETTINGS });
  });

  it("refuses a database that already has properties, and leaves no inventory drift", async () => {
    await expect(writeSeed(database().db, seed)).rejects.toThrow(/already has properties/);
    expect(await findInventoryDrift(database().db)).toEqual([]);
  });

  it("lists the one building with its tiers by their own names, top first", async () => {
    const { properties } = await listProperties(deps);
    expect(properties.map((property) => property.slug)).toEqual([slug]);
    const detail = await getPropertyDetail(deps, { slug });
    expect(detail.tiers.map((tier) => [tier.rank, tier.name.ja])).toEqual([
      [0, "ロイヤルファミリースイート"],
      [1, "ラージファミリースイート"],
      [2, "ファミリースイート"],
    ]);
    expect(detail.address).toMatchObject({
      countryCode: "JP",
      postalCode: "904-0117",
      administrativeArea: "沖縄県",
      addressLine1: "北前1丁目12-1",
    });
    expect(detail).toMatchObject({
      timezone: "Asia/Tokyo",
      currency: "JPY",
      tax: { name: { ja: "消費税" }, basisPoints: 1000, included: true },
    });
    expect(detail.nearby.map((place) => [place.code, place.minutes, place.mode])).toEqual([
      ["convenience-store", 3, "on_foot"],
      ["kitamae-bus-stop", 3, "on_foot"],
      ["hamby-town", 3, "drive"],
      ["araha-beach", 5, "drive"],
      ["american-village", 8, "drive"],
      ["naha-airport", 45, "drive"],
    ]);
  });

  it("sells every unit tonight, for same-day bookings", async () => {
    expect(await left(nightOf(TODAY))).toEqual({
      "royal-family-suite": 1,
      "large-family-suite": 2,
      "family-suite": 1,
    });
  });

  it("is fully booked on one night, and search finds nothing there", async () => {
    expect(await offers(plan.soldOut.building)).toEqual([]);
    const { hits } = await searchProperties(deps, { stay: plan.soldOut.building, occupancy: couple });
    expect(hits).toEqual([]);
  });

  it("books the top tier on 29 February 2028 and keeps the other suites open across it", async () => {
    expect(plan.leapStay).toEqual({ checkIn: "2028-02-27", checkOut: "2028-03-01" });
    expect(await left(plan.leapStay as Stay)).toEqual({ "large-family-suite": 2, "family-suite": 1 });
    expect(await left(plan.soldOut.topTier as Stay)).toEqual({ "large-family-suite": 2, "family-suite": 1 });
  });

  it("has one Large Family Suite left on the one-left night, marked scarce", async () => {
    const large = (await offers(plan.oneLeft)).find((offer) => offer.tier.code === "large-family-suite");
    expect(large).toMatchObject({ availableRooms: 1, scarce: true });
  });

  it("has every unit free on the E2E nights", async () => {
    for (const stay of [plan.lastRoom[0], plan.open[0], plan.open.at(-1)] as Stay[]) {
      expect(await left(stay)).toEqual({ "royal-family-suite": 1, "large-family-suite": 2, "family-suite": 1 });
    }
  });

  it("charges the site's tax-inclusive price for one night in each season", async () => {
    const total = async (code: Parameters<typeof roomOf>[0], date: string) => {
      const offer = (await offers(nightOf(date))).find((entry) => entry.tier.code === code);
      return offer?.ratePlans[0]?.quote.total;
    };
    // 2027-06-08 off, 2027-03-09 shoulder, 2027-05-03 top (Golden Week).
    expect(await total("large-family-suite", "2027-06-08")).toBe(39_000);
    expect(await total("large-family-suite", "2027-03-09")).toBe(44_000);
    expect(await total("large-family-suite", "2027-05-03")).toBe(55_000);
    expect(await total("royal-family-suite", "2027-05-03")).toBe(110_000);
    expect(await total("family-suite", "2027-11-10")).toBe(33_000);
    // Two nights across a season change, off then top (Golden Week): exactly their prices, the tax inside them.
    const offer = (await offers({ checkIn: "2027-04-28" as IsoDate, checkOut: "2027-04-30" as IsoDate })).find(
      (entry) => entry.tier.code === "family-suite",
    );
    expect(offer?.ratePlans[0]?.quote).toMatchObject({
      currency: "JPY",
      roomSubtotal: 76_000,
      taxAmount: 6_909,
      taxIncluded: true,
      total: 76_000,
      taxName: { en: "Consumption tax", ja: "消費税" },
    });
  });

  it("states the 14-day policy in the guest's language: free until 00:00 in Japan on the 14th day before check-in", async () => {
    const stay = plan.open[0] as Stay;
    const [plan14] = (await offers(stay))[0]?.ratePlans ?? [];
    expect(plan14).toMatchObject({
      refundable: true,
      policy: { rules: [{ hoursBeforeCheckIn: 351, chargeBasisPoints: 0 }] },
    });
    const deadline = freeCancellationDeadline(plan14?.policy ?? (null as never));
    expect(deadline).toEqual(localToInstant(addDays(stay.checkIn, -14), "00:00", SITE_TIME_ZONE));
    const text = renderPolicyText(plan14?.policy ?? (null as never), "en", hotelI18n);
    expect(text).toContain(`Free cancellation until ${formatZonedDateTime(deadline as Date, SITE_TIME_ZONE, "en")}.`);
    expect(text).toMatch(/^Free cancellation until \w{3}, \w{3} \d+, \d{4}, 00:00 JST\.$/m);
    expect(text).toMatch(/All times are Japan Standard Time \(JST, Asia\/Tokyo\)\. Check-in is .*, 15:00 JST\.$/);
    expect(text).not.toMatch(/hours before check-in/);
    expect(text).toMatch(/costs 100% of the total price/);
    expect(roomOf("family-suite").ratePlan.refundable).toBe(true);
  });

  it("rates the building from sample reviews", async () => {
    const { rating, properties } = await listProperties(deps);
    expect(rating).toEqual({ average: 9.5, count: 15, includesSamples: true });
    expect(properties[0]?.rating?.count).toBe(15);
  });
});
