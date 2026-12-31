import type { IsoDate } from "@gahyki/thehotel";
import { addDays } from "@gahyki/thehotel/dates";
import { renderPolicyText } from "@gahyki/thehotel/i18n";
import { type PriceQuote, quoteStay } from "@gahyki/thehotel/pricing";
import { describe, expect, it } from "vitest";
import { hotelI18n } from "@/i18n/hotel";
import type { Locale } from "@/i18n/routing";
import { FREE_UNTIL_HOURS } from "@/seed/properties.ts";
import { CONSUMPTION_TAX } from "@/seed/rates.ts";
import { ratePlanSummary } from "./rate-plan-view";
import { CHECK_IN_AT, policy, ratePlan, staysT } from "./test-data";

const HOUR = 3_600_000;
const checkIn = new Date(CHECK_IN_AT).getTime();
// Free until 48 hours before 15:00 on 10 January in Tokyo: 15:00 there (06:00 UTC) on Friday 8 January.
const deadline = new Date(checkIn - 48 * HOUR);
const en = { locale: "en" as Locale, t: staysT("en") };
const summary = (refundable: boolean, now: Date, context: typeof en = en) =>
  ratePlanSummary(ratePlan(refundable, 82_500), { ...context, now });

describe("cancellation", () => {
  it("gives a refundable plan's free-cancellation deadline at the building, with its zone", () => {
    const plan = summary(true, new Date("2027-01-01T00:00:00Z"));
    expect(plan).toMatchObject({
      refundable: true,
      freeNow: true,
      cancellation: "Free cancellation until Fri, Jan 8, 2027, 15:00 JST",
    });
  });

  it("writes the deadline in the guest's language, still at the building", () => {
    const now = new Date("2027-01-01T00:00:00Z");
    expect(summary(true, now, { locale: "ja", t: staysT("ja") }).cancellation).toBe(
      "2027年1月8日(金) 15:00 日本時間まで無料でキャンセルできます",
    );
    expect(summary(true, now, { locale: "zh-TW", t: staysT("zh-TW") }).cancellation).toBe(
      "截至2027年1月8日週五 15:00 日本時間可免費取消",
    );
  });

  it("names the last free day for the building's midnight deadline, and the policy text the deadline, on the 24-hour clock", () => {
    // The building's own policy: free until 00:00 on the 14th day before the 15:00 check-in.
    const plan = ratePlan(true, 82_500, {
      policy: { ...policy(true), rules: [{ hoursBeforeCheckIn: FREE_UNTIL_HOURS, chargeBasisPoints: 0 }] },
    });
    const at = (locale: Locale) =>
      ratePlanSummary(plan, { locale, t: staysT(locale), now: new Date("2026-12-20T00:00:00Z") });
    // 00:00 on 27 December: 26 December is the last free day, which "until 27 December" would hide.
    expect(at("en").cancellation).toBe("Free cancellation until the end of Sat, Dec 26, 2026 (JST)");
    expect(at("ja").cancellation).toBe("2026年12月26日(土)まで無料でキャンセルできます（日本時間）");
    expect(at("zh-TW").cancellation).toBe("2026年12月26日週六（日本時間）當天及之前可免費取消");
    expect(at("ko").cancellation).toBe("2026년 12월 26일 (토)까지 무료로 취소하실 수 있습니다(일본 시간)");
    expect(at("en").policyText.split("\n")).toEqual([
      "Free cancellation before Sun, Dec 27, 2026, 00:00 JST.",
      "From Sun, Dec 27, 2026, 00:00 JST, cancelling or not showing up costs 100% of the total price.",
      "All times are Japan Standard Time (JST). Check-in is Sun, Jan 10, 2027, 15:00 JST.",
    ]);
    expect(at("ja").policyText.split("\n")).toEqual([
      "2026年12月27日(日) 00:00 日本時間より前であれば、無料でキャンセルできます。",
      "2026年12月27日(日) 00:00 日本時間以降のキャンセル、および無断不泊（ノーショー）の場合は、合計金額の100%を申し受けます。",
      "時刻はすべて日本時間（JST）です。チェックインは2027年1月10日(日) 15:00 日本時間です。",
    ]);
    expect(at("zh-TW").policyText).toContain("2026年12月27日週日 00:00 日本時間之前可免費取消。");
    expect(at("ko").policyText).toContain("2026년 12월 27일 (일) 00:00 일본 시간 전까지는 무료로 취소할 수 있습니다.");
    for (const locale of ["en", "zh-TW", "ko", "zh-CN", "ja"] as const) {
      expect(`${at(locale).cancellation}\n${at(locale).policyText}`).not.toMatch(/AM|PM|上午|下午|오전|오후| 0:00/);
    }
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
      renderPolicyText(plan.policy, "ko", hotelI18n),
    );
  });
});

describe("prices", () => {
  const d = (date: string) => date as IsoDate;
  // The Family Suite's shoulder price: 38,000 yen a night, consumption tax included, as the building's site quotes it.
  const shoulder = 38_000;
  const nights = (rates: number[], rooms = 1, included = true) =>
    quoteStay({
      stay: { checkIn: d("2027-03-10"), checkOut: addDays(d("2027-03-10"), rates.length) },
      occupancy: { adults: 2, children: 0, rooms },
      currency: "JPY",
      nightlyRates: rates.map((rate, index) => ({ date: addDays(d("2027-03-10"), index), rate })),
      fees: [],
      tax: { ...CONSUMPTION_TAX, included },
    });
  const summaryOf = (quote: PriceQuote) =>
    ratePlanSummary(ratePlan(true, quote.total, { quote }), { ...en, now: new Date(0) });

  it("shows TheHotel's tax-inclusive total in its currency and a night's price", () => {
    const plan = ratePlan(true, 82_500);
    expect(ratePlanSummary(plan, { ...en, now: new Date(0) })).toMatchObject({
      total: 82_500,
      currency: "JPY",
      nights: 2,
      rooms: 1,
    });
    expect(summaryOf(nights([shoulder]))).toMatchObject({ total: 38_000, perNight: 38_000 });
  });

  it("totals exactly the building's prices, which include the tax", () => {
    expect(summaryOf(nights([shoulder, shoulder]))).toMatchObject({ total: 76_000, perNight: 38_000 });
    expect(summaryOf(nights([shoulder, shoulder, shoulder], 2))).toMatchObject({
      total: 228_000,
      perNight: 76_000,
      rooms: 2,
    });
  });

  it("adds a night's own tax where the prices leave it out, never the total over the nights", () => {
    // 34,546 yen with its 10% (3,454, rounded down) is 38,000; the tax once on two nights, 69,092 yen, is 6,909.
    expect(summaryOf(nights([34_546, 34_546], 1, false))).toMatchObject({ total: 76_001, perNight: 38_000 });
  });

  it("says what the total holds in fees, which the nightly price leaves out", () => {
    // test-data's quote has a ¥3,000 cleaning fee; the building's own have none.
    expect(ratePlanSummary(ratePlan(true, 57_000), { ...en, now: new Date(0) }).fees).toBe(3_000);
    expect(summaryOf(nights([shoulder, shoulder])).fees).toBe(0);
  });

  it("gives no nightly price when the nights cost different amounts", () => {
    expect(summaryOf(nights([shoulder, 43_000])).perNight).toBeNull();
  });
});
