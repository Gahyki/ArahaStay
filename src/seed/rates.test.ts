import type { IsoDate } from "@gahyki/thehotel";
import { eachNight } from "@gahyki/thehotel/dates";
import { quoteStay } from "@gahyki/thehotel/pricing";
import { describe, expect, it } from "vitest";
import { buildSeed } from "./build.ts";
import { building, roomOf, TIERS } from "./properties.ts";
import { CONSUMPTION_TAX, SITE_PRICES, seasonOf } from "./rates.ts";

const day = (date: string) => date as IsoDate;

describe("seasons", () => {
  it.each([
    ["2027-01-03", "top"],
    ["2027-01-04", "off"],
    ["2027-02-14", "shoulder"],
    ["2027-03-31", "shoulder"],
    ["2027-04-28", "off"],
    ["2027-04-29", "top"],
    ["2027-05-05", "top"],
    ["2027-05-06", "shoulder"],
    ["2027-06-15", "off"],
    ["2027-07-20", "shoulder"],
    ["2027-08-12", "shoulder"],
    ["2027-08-13", "top"],
    ["2027-08-16", "top"],
    ["2027-08-17", "shoulder"],
    ["2027-11-30", "off"],
    ["2027-12-28", "shoulder"],
    ["2027-12-29", "top"],
    ["2028-02-29", "shoulder"],
  ] as const)("the night of %s is %s season", (date, season) => {
    expect(seasonOf(day(date))).toBe(season);
  });
});

describe("prices", () => {
  // Copied from the site's rates table (docs/architecture.md, Demo data), not from SITE_PRICES: every other check reads
  // SITE_PRICES, so only these catch a mistyped price.
  it("are the site's nine 'from' prices, per unit per night, tax included", () => {
    expect(SITE_PRICES).toEqual({
      "royal-family-suite": { off: 80_000, shoulder: 95_000, top: 110_000 },
      "large-family-suite": { off: 39_000, shoulder: 44_000, top: 55_000 },
      "family-suite": { off: 33_000, shoulder: 38_000, top: 43_000 },
    });
  });
});

describe("tax", () => {
  it("is Japan's 10% consumption tax, in the building's yen prices", () => {
    expect(building.property).toMatchObject({
      currency: "JPY",
      taxName: CONSUMPTION_TAX.name,
      taxBasisPoints: 1000,
      pricesIncludeTax: true,
      taxRounding: "floor",
    });
    expect(CONSUMPTION_TAX.name).toMatchObject({ en: "Consumption tax", ja: "消費税" });
  });

  it("prices any stay at exactly the site's prices, its consumption tax inside them", () => {
    const quote = quoteStay({
      stay: { checkIn: day("2027-04-28"), checkOut: day("2027-04-30") },
      occupancy: { adults: 2, children: 0, rooms: 1 },
      currency: "JPY",
      // An off-season night, then Golden Week's first, in the Large Family Suite.
      nightlyRates: [
        { date: day("2027-04-28"), rate: SITE_PRICES["large-family-suite"].off },
        { date: day("2027-04-29"), rate: SITE_PRICES["large-family-suite"].top },
      ],
      fees: [],
      tax: CONSUMPTION_TAX,
    });
    expect(quote).toMatchObject({ roomSubtotal: 94_000, total: 94_000, taxIncluded: true });
    // The tax in 94,000 yen: 94,000 × 10 / 110, rounded down.
    expect(quote.taxAmount).toBe(8_545);
  });
});

describe("the seed's rates", () => {
  const seed = buildSeed(day("2026-12-30"));
  const rateDays = seed.content.flatMap((content) => content.rateDays ?? []);

  it("is the shoulder price on the plan and the off or top price on each of those nights", () => {
    for (const { code } of TIERS) {
      const { ratePlan } = roomOf(code);
      expect(ratePlan.nightlyRate).toBe(SITE_PRICES[code].shoulder);
      for (const date of eachNight({ checkIn: seed.plan.today, checkOut: seed.plan.inventoryEnd })) {
        const season = seasonOf(date);
        const own = rateDays.filter((entry) => entry.ratePlanId === ratePlan.id && entry.date === date);
        expect(own.map((entry) => entry.nightlyRate)).toEqual(season === "shoulder" ? [] : [SITE_PRICES[code][season]]);
      }
    }
  });
});
