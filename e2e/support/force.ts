import type { Page } from "@playwright/test";
import { FORCE_HEADER, type ForcedOutcome } from "../../src/payments/force";

// The mock payment force switch (src/payments/force.ts). The server must run with MOCK_PAYMENT_CONTROLS=1.
// A forced outcome applies the first time the mock provider sees an idempotency key; a retry of the same attempt
// is then processed normally, and a new attempt is forced only if its request carries the switch again.

export type { ForcedOutcome };

/** For API calls: `request.post(url, { headers: forceHeaders("decline") })`. */
export const forceHeaders = (outcome: ForcedOutcome | null): Record<string, string> =>
  outcome ? { [FORCE_HEADER]: outcome } : {};

/** A booking page URL with ?mockPayment=, which the page sends on as the header. */
export function withMockPayment(path: string, outcome: ForcedOutcome): string {
  const url = new URL(path, "http://site.invalid");
  url.searchParams.set("mockPayment", outcome);
  return `${url.pathname}${url.search}${url.hash}`;
}

/**
 * Adds the header to the page's booking API calls from now on; null stops it. Lets a test change the outcome
 * between attempts without reloading (for example decline, then success with another method).
 */
export async function forcePayments(page: Page, outcome: ForcedOutcome | null): Promise<void> {
  await page.unroute("**/api/hotel/bookings**");
  if (!outcome) return;
  await page.route("**/api/hotel/bookings**", (route) =>
    route.continue({ headers: { ...route.request().headers(), [FORCE_HEADER]: outcome } }),
  );
}
