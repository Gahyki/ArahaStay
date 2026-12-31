import { evaluateCancellation, freeCancellationDeadline } from "@gahyki/thehotel/cancellation";
import type { Locale } from "@gahyki/thehotel/client";
import { renderPolicyText } from "@gahyki/thehotel/i18n";
import { computeTax, type PriceQuote } from "@gahyki/thehotel/pricing";
import type { RatePlanOffer } from "@gahyki/thehotel/search";
import { hotelI18n, localize } from "@/i18n/hotel";
import { freeUntilValues } from "@/lib/hotel-time";
import type { StaysTranslator } from "./translator";

export interface RatePlanSummary {
  id: string;
  name: string;
  refundable: boolean;
  /** Tax-inclusive, in the minor unit of currency. */
  total: number;
  currency: string;
  /** A night of the rooms with its tax, when every night costs the same; null when the nights differ. */
  perNight: number | null;
  nights: number;
  rooms: number;
  /** The fees inside the total (a cleaning fee, say), which the nightly price leaves out; 0 without any. */
  fees: number;
  /** Free cancellation until a deadline in the building's zone, what cancelling costs now, or non-refundable. */
  cancellation: string;
  /** True while cancelling is still free. */
  freeNow: boolean;
  /** The full policy, one sentence per line, as TheHotel stores it on the booking. */
  policyText: string;
}

export function ratePlanSummary(
  plan: RatePlanOffer,
  { locale, now, t }: { locale: Locale; now: Date; t: StaysTranslator },
): RatePlanSummary {
  const { quote, policy } = plan;
  const deadline = freeCancellationDeadline(policy);
  // At the deadline itself cancelling is still free, as TheHotel evaluates it.
  const freeNow = deadline !== null && deadline.getTime() >= now.getTime();
  let cancellation: string;
  if (!plan.refundable) cancellation = t("ratePlan.nonRefundable");
  else if (freeNow) {
    const until = freeUntilValues(deadline, policy.timezone, locale);
    cancellation =
      until.key === "freeThrough" ? t("ratePlan.freeThrough", until.values) : t("ratePlan.freeUntil", until.values);
  } else {
    const { chargeBasisPoints } = evaluateCancellation(policy, { at: now, total: quote.total, paid: 0 });
    const full = chargeBasisPoints >= 10_000;
    const percent = chargeBasisPoints / 100;
    // Without a deadline the policy never had a free window, so nothing has "ended".
    if (deadline === null) cancellation = full ? t("ratePlan.chargeNowFull") : t("ratePlan.chargeNow", { percent });
    else cancellation = full ? t("ratePlan.freeEndedFull") : t("ratePlan.freeEnded", { percent });
  }
  return {
    id: plan.ratePlanId,
    name: localize(plan.name, locale),
    refundable: plan.refundable,
    total: quote.total,
    currency: quote.currency,
    perNight: nightlyPrice(quote),
    nights: quote.nights,
    rooms: quote.rooms,
    fees: quote.feeTotal,
    cancellation,
    freeNow,
    policyText: renderPolicyText(policy, locale, hotelI18n),
  };
}

/**
 * One night of the rooms as the guest pays it: the nightly rate, with its own tax where the prices leave the tax
 * out. Not total / nights, which a stay's single rounding of the tax could move by a minor unit.
 */
export function nightlyPrice(quote: PriceQuote): number | null {
  const rates = new Set(quote.lines.filter((line) => line.kind === "room_night").map((line) => line.unitAmount));
  if (rates.size !== 1) return null;
  const [rate = 0] = rates;
  const tax = quote.taxIncluded
    ? 0
    : computeTax(rate, { basisPoints: quote.taxBasisPoints, included: false, rounding: quote.taxRounding });
  return (rate + tax) * quote.rooms;
}
