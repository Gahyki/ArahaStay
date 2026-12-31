import { formatMoney } from "@gahyki/thehotel/client";

// A price in its property's currency (the seed's building: whole yen). CLDR picks the symbol per locale: "JP¥" in
// zh-CN and ko keeps yen from reading as yuan or won.
export function formatPrice(amount: number, currency: string, locale: string): string {
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new RangeError(`Price must be a whole, non-negative number of minor units, got ${amount}`);
  }
  return formatMoney(amount, currency, locale);
}

/** An amount and its currency, as TheHotel gives a total (a quote's total and currency). */
export interface Amount {
  amount: number;
  currency: string;
}

export function totalOf(quote: { total: number; currency: string }): Amount {
  return { amount: quote.total, currency: quote.currency };
}
