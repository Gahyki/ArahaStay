import type { PaymentMethod, PaymentOperation, PaymentPort, PaymentResult } from "@gahyki/thehotel/payments";
import { alipay } from "./adapters/alipay";
import { card } from "./adapters/card";
import { kakaoPay } from "./adapters/kakao-pay";
import { wechatPay } from "./adapters/wechat-pay";
import type { MockContext, MockProvider } from "./provider";
import { failed } from "./results";

export const providers: Readonly<Record<PaymentMethod, MockProvider>> = {
  card,
  alipay,
  wechat_pay: wechatPay,
  kakao_pay: kakaoPay,
};

// Capture, refund and cancel carry no method, so they go to the adapter whose reference it is. TheHotel's booking
// fixtures (the demo seed) carry fixture_<n>; the mock settles those like a card, so staff can cancel seeded stays.
function owner(reference: string): MockProvider | null {
  if (reference.startsWith("fixture_")) return card;
  return Object.values(providers).find((provider) => provider.owns(reference)) ?? null;
}

function unknownPayment(operation: PaymentOperation): Promise<PaymentResult> {
  return Promise.resolve(failed(operation, "resource_missing", "No payment has this reference.", false, {}));
}

/** Picks the adapter: by method for authorize and retrieve, by provider reference for the rest. */
export function createRouter(ctx: MockContext): PaymentPort {
  return {
    authorize: (request) => providers[request.method].authorize(request, ctx),
    capture: (request) => owner(request.providerReference)?.capture(request, ctx) ?? unknownPayment("capture"),
    cancelAuthorization: (request) =>
      owner(request.providerReference)?.cancelAuthorization(request, ctx) ?? unknownPayment("cancel_authorization"),
    refund: (request) => owner(request.providerReference)?.refund(request, ctx) ?? unknownPayment("refund"),
    retrieve: (request) => providers[request.method].retrieve(request, ctx),
  };
}
