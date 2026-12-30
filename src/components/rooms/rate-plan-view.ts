import { evaluateCancellation, freeCancellationDeadline } from "@gahyki/thehotel/cancellation";
import { formatHotelDateTime, type Locale, localize } from "@gahyki/thehotel/client";
import { renderPolicyText } from "@gahyki/thehotel/i18n";
import { consumptionTax, type PriceQuote } from "@gahyki/thehotel/pricing";
import type { RatePlanOffer } from "@gahyki/thehotel/search";
import type { StaysTranslator } from "./translator";

export interface RatePlanSummary {
  id: string;
  name: string;
  refundable: boolean;
  /** Tax-inclusive, whole yen. */
  totalYen: number;
  /** A night of the rooms with its own tax, when every night costs the same; null when the nights differ. */
  perNightYen: number | null;
  nights: number;
  rooms: number;
  /** Free cancellation until a JST deadline, what cancelling costs now, or non-refundable. */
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
  else if (freeNow) cancellation = t("ratePlan.freeUntil", { deadline: formatHotelDateTime(deadline, locale) });
  else {
    const { chargeBasisPoints } = evaluateCancellation(policy, { at: now, totalYen: quote.totalYen, paidYen: 0 });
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
    totalYen: quote.totalYen,
    perNightYen: nightlyPriceYen(quote),
    nights: quote.nights,
    rooms: quote.rooms,
    cancellation,
    freeNow,
    policyText: renderPolicyText(policy, locale),
  };
}

// Not total / nights: TheHotel taxes the stay once, so a total can be a yen above its nights' prices.
export function nightlyPriceYen(quote: PriceQuote): number | null {
  const rates = new Set(quote.lines.filter((line) => line.kind === "room_night").map((line) => line.unitYen));
  if (rates.size !== 1) return null;
  const [rate = 0] = rates;
  return (rate + consumptionTax(rate, quote.taxBasisPoints)) * quote.rooms;
}
