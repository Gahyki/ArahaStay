// The development force switch: ?mockPayment=<outcome> on the booking page becomes the x-mock-payment header.
// The server honors it only when MOCK_PAYMENT_CONTROLS=1, so passing it on is harmless anywhere else.
export const MOCK_PAYMENT_PARAM = "mockPayment";
export const MOCK_PAYMENT_HEADER = "x-mock-payment";

import { firstParam } from "@/lib/stay-query";

const VALUE = /^[a-z0-9_:-]{1,64}$/i;

/** The query value when it is a plausible outcome name (so it is a valid header value), else null. */
export function readMockPayment(value: string | string[] | undefined): string | null {
  const one = firstParam(value);
  return one !== null && VALUE.test(one) ? one : null;
}
