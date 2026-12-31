import type { PaymentOperation, PaymentPort, PaymentResult } from "@gahyki/thehotel/payments";
import { alipay } from "./adapters/alipay";
import { card } from "./adapters/card";
import { kakaoPay } from "./adapters/kakao-pay";
import { wechatPay } from "./adapters/wechat-pay";
import { isMockMethod, type MockMethod } from "./methods";
import type { MockContext, MockProvider } from "./provider";
import { failed } from "./results";

export const providers: Readonly<Record<MockMethod, MockProvider>> = {
  card,
  alipay,
  wechat_pay: wechatPay,
  kakao_pay: kakaoPay,
};

// TheHotel sends only the methods the site registered (PAYMENT_METHODS), each of which has an adapter here.
function adapter(method: string): MockProvider {
  if (!isMockMethod(method)) throw new Error(`No mock adapter for payment method ${method}`);
  return providers[method];
}

// TheHotel's booking fixtures (the demo seed) carry fixture_<n>; every adapter settles those, so staff can cancel
// seeded stays.
const isFixture = (reference: string) => /^fixture_\d+$/.test(reference);

/** The method's adapter when it handed out the reference: a provider refuses a payment it never made. */
function holder(method: string, reference: string): MockProvider | null {
  const provider = adapter(method);
  return provider.owns(reference) || isFixture(reference) ? provider : null;
}

function unknownPayment(operation: PaymentOperation): Promise<PaymentResult> {
  return Promise.resolve(failed(operation, "resource_missing", "No payment has this reference.", false, {}));
}

/** Picks the adapter by the request's method: TheHotel names the attempt's on every request. */
export function createRouter(ctx: MockContext): PaymentPort {
  return {
    authorize: (request) => adapter(request.method).authorize(request, ctx),
    capture: (request) =>
      holder(request.method, request.providerReference)?.capture(request, ctx) ?? unknownPayment("capture"),
    cancelAuthorization: (request) =>
      holder(request.method, request.providerReference)?.cancelAuthorization(request, ctx) ??
      unknownPayment("cancel_authorization"),
    refund: (request) =>
      holder(request.method, request.providerReference)?.refund(request, ctx) ?? unknownPayment("refund"),
    retrieve: (request) => adapter(request.method).retrieve(request, ctx),
  };
}
