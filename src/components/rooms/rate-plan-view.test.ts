import type { IsoDate } from "@gahyki/thehotel";
import { addDays } from "@gahyki/thehotel/dates";
import { renderPolicyText } from "@gahyki/thehotel/i18n";
import { type PriceQuote, quoteStay } from "@gahyki/thehotel/pricing";
import { describe, expect, it } from "vitest";
import type { Locale } from "@/i18n/routing";
import { rateBeforeTax } from "@/seed/rates.ts";
import { ratePlanSummary } from "./rate-plan-view";
import { CHECK_IN_AT, policy, ratePlan, staysT } from "./test-data";

const HOUR = 3_600_000;
const checkIn = new Date(CHECK_IN_AT).getTime();
// Free until 48 hours before 15:00 JST on 10 January: 15:00 JST (06:00 UTC) on Friday 8 January.
const deadline = new Date(checkIn - 48 * HOUR);
const en = { locale: "en" as Locale, t: staysT("en") };
const summary = (refundable: boolean, now: Date, context: typeof en = en) =>
  ratePlanSummary(ratePlan(refundable, 82_500), { ...context, now });

describe("cancellation", () => {
  it("gives a refundable plan's free-cancellation deadline in JST", () => {
    const plan = summary(true, new Date("2027-01-01T00:00:00Z"));
    expect(plan).toMatchObject({
      refundable: true,
      freeNow: true,
      cancellation: "Free cancellation until Fri, Jan 8, 2027, 15:00 JST",
    });
  });

  it("writes the deadline in the guest's language, still in JST", () => {
    const now = new Date("2027-01-01T00:00:00Z");
    expect(summary(true, now, { locale: "ja", t: staysT("ja") }).cancellation).toBe(
      "2027年1月8日(金) 15:00 JSTまで無料でキャンセルできます",
    );
    expect(summary(true, now, { locale: "zh-TW", t: staysT("zh-TW") }).cancellation).toBe(
      "截至2027年1月8日（週五）15:00 JST可免費取消",
    );
  });

  it("is still free at the deadline itself, as TheHotel charges it", () => {
    expect(summary(true, deadline)).toMatchObject({ freeNow: true });
    expect(summary(true, new Date(deadline.getTime() + 1))).toMatchObject({
      freeNow: false,
      cancellation: "Free cancellation has ended: cancelling now costs 50% of the total",
    });
  });

  it("says the full price once the last window has passed", () => {
    expect(summary(true, new Date(checkIn - 2 * HOUR))).toMatchObject({
      freeNow: false,
      cancellation: "Free cancellation has ended: cancelling now costs the full price",
    });
  });

  it("never says free cancellation has ended when the policy had no free window", () => {
    const noFreeWindow = (rules: { hoursBeforeCheckIn: number; chargeBasisPoints: number }[]) =>
      ratePlanSummary(ratePlan(true, 82_500, { policy: { ...policy(true), rules } }), {
        ...en,
        now: new Date("2027-01-01T00:00:00Z"),
      });
    expect(noFreeWindow([{ hoursBeforeCheckIn: 72, chargeBasisPoints: 3000 }])).toMatchObject({
      refundable: true,
      freeNow: false,
      cancellation: "Cancelling now costs 30% of the total",
    });
    expect(noFreeWindow([]).cancellation).toBe("Cancelling now costs the full price");
  });

  it("marks a non-refundable plan as such, with no deadline", () => {
    expect(summary(false, new Date("2027-01-01T00:00:00Z"))).toMatchObject({
      refundable: false,
      freeNow: false,
      cancellation: "No refund if you cancel",
    });
  });

  it("carries TheHotel's full policy text in the guest's language", () => {
    const plan = ratePlan(true, 82_500);
    expect(ratePlanSummary(plan, { locale: "ko", t: staysT("ko"), now: new Date(0) }).policyText).toBe(
      renderPolicyText(plan.policy, "ko"),
    );
  });
});

describe("prices", () => {
  const d = (date: string) => date as IsoDate;
  // The Family Suite's shoulder rate: 38,000 yen a night with tax, the building's own price.
  const shoulder = rateBeforeTax(38_000);
  const nights = (rates: number[], rooms = 1) =>
    quoteStay({
      stay: { checkIn: d("2027-03-10"), checkOut: addDays(d("2027-03-10"), rates.length) },
      occupancy: { adults: 2, children: 0, rooms },
      nightlyRates: rates.map((rateYen, index) => ({ date: addDays(d("2027-03-10"), index), rateYen })),
      fees: [],
      consumptionTaxBasisPoints: 1000,
    });
  const summaryOf = (quote: PriceQuote) =>
    ratePlanSummary(ratePlan(true, quote.totalYen, { quote }), { ...en, now: new Date(0) });

  it("shows TheHotel's tax-inclusive total and a night's price with its own tax, never a pre-tax amount", () => {
    const plan = ratePlan(true, 82_500);
    expect(plan.quote.taxableYen).toBeLessThan(plan.quote.totalYen);
    expect(ratePlanSummary(plan, { ...en, now: new Date(0) })).toMatchObject({ totalYen: 82_500, nights: 2, rooms: 1 });
    expect(summaryOf(nights([shoulder]))).toMatchObject({ totalYen: 38_000, perNightYen: 38_000 });
  });

  it("takes the nightly price from the nights, not the total, which carries the stay's tax rounding", () => {
    // Tax once on 69,092 yen is 6,909: the two nights come to 76,001, yet each is the building's 38,000.
    expect(summaryOf(nights([shoulder, shoulder]))).toMatchObject({ totalYen: 76_001, perNightYen: 38_000 });
    expect(summaryOf(nights([shoulder, shoulder, shoulder], 2))).toMatchObject({
      totalYen: 228_003,
      perNightYen: 76_000,
      rooms: 2,
    });
  });

  it("gives no nightly price when the nights cost different amounts", () => {
    expect(summaryOf(nights([shoulder, rateBeforeTax(43_000)])).perNightYen).toBeNull();
  });
});
