import type { IsoDate, LocalizedText } from "@gahyki/thehotel";
import { type QuoteInput, quoteStay } from "@gahyki/thehotel/pricing";
import { describe, expect, it } from "vitest";
import { type ReviewLine, reviewLines, taxPercent } from "./review-lines";

const text = (en: string): LocalizedText => ({ en, ja: en, "zh-CN": en, "zh-TW": en, ko: en });
const d = (date: string) => date as IsoDate;
const consumptionTax = { name: { en: "Consumption tax", ja: "消費税" }, basisPoints: 1000, rounding: "floor" } as const;
const sum = (lines: readonly ReviewLine[]) => lines.reduce((total, line) => total + line.amount, 0);
const withoutTax = (lines: readonly ReviewLine[]) => lines.filter((line) => line.kind !== "tax");

// A leap stay, 27 February to 1 March 2028: three nights, two rates, two rooms.
const leapStay = (included: boolean) =>
  quoteStay({
    stay: { checkIn: d("2028-02-27"), checkOut: d("2028-03-01") },
    occupancy: { adults: 3, children: 1, rooms: 2 },
    currency: "JPY",
    nightlyRates: [
      { date: d("2028-02-27"), rate: 18_000 },
      { date: d("2028-02-28"), rate: 18_000 },
      { date: d("2028-02-29"), rate: 21_500 },
    ],
    fees: [
      { code: "cleaning", name: text("Cleaning"), kind: "per_stay", amount: 5_500, taxable: true },
      { code: "towels", name: text("Beach towels"), kind: "per_night", amount: 300, taxable: true },
      { code: "lodging_tax", name: text("Lodging tax"), kind: "per_guest_night", amount: 200, taxable: false },
    ],
    tax: { ...consumptionTax, included },
  });

describe("review lines", () => {
  it("with prices that include the tax (the building's): rooms and fees add up to the total, the tax is part of it", () => {
    const quote = leapStay(true);
    const lines = reviewLines(quote);
    expect(sum(withoutTax(lines))).toBe(quote.total);
    expect(lines.at(-1)).toEqual({
      kind: "tax",
      name: consumptionTax.name,
      basisPoints: 1000,
      included: true,
      amount: quote.taxAmount,
    });
  });

  it("with prices that leave it out: every line adds up to the total", () => {
    const quote = leapStay(false);
    expect(sum(reviewLines(quote))).toBe(quote.total);
    expect(reviewLines(quote).at(-1)).toMatchObject({ kind: "tax", included: false, amount: quote.taxAmount });
  });

  it("group room nights by nightly rate, then fees, then the 10% tax", () => {
    const lines = reviewLines(leapStay(true));
    expect(lines.map((line) => line.kind)).toEqual(["rooms", "rooms", "fee", "fee", "fee", "tax"]);
    expect(lines[0]).toEqual({ kind: "rooms", nights: 2, rooms: 2, unitAmount: 18_000, amount: 72_000 });
    expect(lines[1]).toEqual({ kind: "rooms", nights: 1, rooms: 2, unitAmount: 21_500, amount: 43_000 });
    expect(taxPercent(1000)).toBe("10");
  });

  it("keep fee names and quantities", () => {
    const fees = reviewLines(leapStay(true)).filter((line) => line.kind === "fee");
    expect(fees.map((fee) => [fee.code, fee.name?.en, fee.quantity])).toEqual([
      ["cleaning", "Cleaning", 1],
      ["towels", "Beach towels", 6],
      ["lodging_tax", "Lodging tax", 12],
    ]);
  });

  it("add up for a one-night stay too", () => {
    const input: QuoteInput = {
      stay: { checkIn: d("2027-01-10"), checkOut: d("2027-01-11") },
      occupancy: { adults: 2, children: 0, rooms: 1 },
      currency: "JPY",
      nightlyRates: [{ date: d("2027-01-10"), rate: 44_000 }],
      fees: [],
      tax: { ...consumptionTax, included: true },
    };
    const one = quoteStay(input);
    expect(one.total).toBe(44_000);
    expect(sum(withoutTax(reviewLines(one)))).toBe(one.total);
    expect(reviewLines(one)).toHaveLength(2);
  });
});
