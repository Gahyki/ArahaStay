import type { IsoDate } from "@gahyki/thehotel";
import { eachNight } from "@gahyki/thehotel/dates";
import { quoteStay } from "@gahyki/thehotel/pricing";
import { describe, expect, it } from "vitest";
import { buildSeed } from "./build.ts";
import { roomOf, TIERS } from "./properties.ts";
import { rateBeforeTax, SITE_PRICES, seasonOf } from "./rates.ts";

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

describe("tax", () => {
  it("prices one night, with TheHotel's 10% tax, at exactly the site's tax-inclusive price", () => {
    for (const prices of Object.values(SITE_PRICES)) {
      for (const price of Object.values(prices)) {
        const rate = rateBeforeTax(price);
        const quote = quoteStay({
          stay: { checkIn: day("2027-01-10"), checkOut: day("2027-01-11") },
          occupancy: { adults: 2, children: 0, rooms: 1 },
          nightlyRates: [{ date: day("2027-01-10"), rateYen: rate }],
          fees: [],
          consumptionTaxBasisPoints: 1000,
        });
        expect([quote.roomSubtotalYen, quote.totalYen]).toEqual([rate, price]);
      }
    }
    expect(rateBeforeTax(44_000)).toBe(40_000);
    expect(rateBeforeTax(39_000)).toBe(35_455);
  });

  it("refuses a price no whole-yen rate reaches", () => {
    // With tax, a rate of 19 yen comes to 20 and one of 20 to 22: nothing comes to 21.
    expect(() => rateBeforeTax(21)).toThrow(/21 yen/);
    expect(() => rateBeforeTax(40_006)).toThrow(/40006 yen/);
  });
});

describe("the seed's rates", () => {
  const seed = buildSeed(day("2026-12-30"));
  const rateDays = seed.content.flatMap((content) => content.rateDays ?? []);

  it("is the shoulder price on the plan and the off or top price on each of those nights", () => {
    for (const { code } of TIERS) {
      const { ratePlan } = roomOf(code);
      expect(ratePlan.nightlyRateYen).toBe(rateBeforeTax(SITE_PRICES[code].shoulder));
      for (const date of eachNight({ checkIn: seed.plan.today, checkOut: seed.plan.inventoryEnd })) {
        const season = seasonOf(date);
        const own = rateDays.filter((entry) => entry.ratePlanId === ratePlan.id && entry.date === date);
        expect(own.map((entry) => entry.nightlyRateYen)).toEqual(
          season === "shoulder" ? [] : [rateBeforeTax(SITE_PRICES[code][season])],
        );
      }
    }
  });
});
