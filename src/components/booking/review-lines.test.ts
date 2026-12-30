import type { IsoDate, LocalizedText } from "@gahyki/thehotel";
import { quoteStay } from "@gahyki/thehotel/pricing";
import { describe, expect, it } from "vitest";
import { type ReviewLine, reviewLines, taxPercent } from "./review-lines";

const text = (en: string): LocalizedText => ({ en, ja: en, zhCN: en, zhTW: en, ko: en });
const d = (date: string) => date as IsoDate;
const sumLines = (lines: readonly ReviewLine[]) => lines.reduce((sum, line) => sum + line.amountYen, 0);

// A leap stay, 27 February to 1 March 2028: three nights, two rates, two rooms.
const quote = quoteStay({
  stay: { checkIn: d("2028-02-27"), checkOut: d("2028-03-01") },
  occupancy: { adults: 3, children: 1, rooms: 2 },
  nightlyRates: [
    { date: d("2028-02-27"), rateYen: 18_000 },
    { date: d("2028-02-28"), rateYen: 18_000 },
    { date: d("2028-02-29"), rateYen: 21_500 },
  ],
  fees: [
    { code: "cleaning", name: text("Cleaning"), kind: "per_stay", amountYen: 5_500, taxable: true },
    { code: "towels", name: text("Beach towels"), kind: "per_night", amountYen: 300, taxable: true },
    { code: "lodging_tax", name: text("Lodging tax"), kind: "per_guest_night", amountYen: 200, taxable: false },
  ],
  consumptionTaxBasisPoints: 1000,
});

describe("review lines", () => {
  it("add up to the quote's tax-inclusive total", () => {
    const lines = reviewLines(quote);
    expect(sumLines(lines)).toBe(quote.totalYen);
    expect(sumLines(lines)).toBe(quote.lines.reduce((sum, line) => sum + line.amountYen, 0));
  });

  it("group room nights by nightly rate, then fees, then the 10% tax", () => {
    const lines = reviewLines(quote);
    expect(lines.map((line) => line.kind)).toEqual(["rooms", "rooms", "fee", "fee", "fee", "tax"]);
    expect(lines[0]).toEqual({ kind: "rooms", nights: 2, rooms: 2, unitYen: 18_000, amountYen: 72_000 });
    expect(lines[1]).toEqual({ kind: "rooms", nights: 1, rooms: 2, unitYen: 21_500, amountYen: 43_000 });
    expect(lines[5]).toEqual({ kind: "tax", basisPoints: 1000, amountYen: quote.taxYen });
    expect(taxPercent(1000)).toBe("10");
  });

  it("keep fee names and quantities", () => {
    const fees = reviewLines(quote).filter((line) => line.kind === "fee");
    expect(fees.map((fee) => [fee.code, fee.name?.en, fee.quantity])).toEqual([
      ["cleaning", "Cleaning", 1],
      ["towels", "Beach towels", 6],
      ["lodging_tax", "Lodging tax", 12],
    ]);
  });

  it("add up for a one-night stay too", () => {
    const one = quoteStay({
      stay: { checkIn: d("2027-01-10"), checkOut: d("2027-01-11") },
      occupancy: { adults: 2, children: 0, rooms: 1 },
      nightlyRates: [{ date: d("2027-01-10"), rateYen: 12_345 }],
      fees: [],
      consumptionTaxBasisPoints: 1000,
    });
    expect(sumLines(reviewLines(one))).toBe(one.totalYen);
    expect(reviewLines(one)).toHaveLength(2);
  });
});
