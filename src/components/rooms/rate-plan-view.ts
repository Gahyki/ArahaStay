import { evaluateCancellation, freeCancellationDeadline } from "@gahyki/thehotel/cancellation";
import { formatHotelDateTime, type Locale, localize } from "@gahyki/thehotel/client";
import { renderPolicyText } from "@gahyki/thehotel/i18n";
import type { RatePlanOffer } from "@gahyki/thehotel/search";
import type { StaysTranslator } from "./translator";

export interface RatePlanSummary {
  id: string;
  name: string;
  refundable: boolean;
  /** Tax-inclusive, whole yen. */
  totalYen: number;
  /** The total spread over the nights, rounded to the yen. */
  perNightYen: number;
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
    perNightYen: Math.round(quote.totalYen / quote.nights),
    nights: quote.nights,
    rooms: quote.rooms,
    cancellation,
    freeNow,
    policyText: renderPolicyText(policy, locale),
  };
}
