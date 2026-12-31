import type { DeclineCode, PaymentResult } from "@gahyki/thehotel/payments";
import { digest, signature } from "../derive";
import { forcedDeclineCode, isDecline } from "../force";
import {
  type Charge,
  chargeOf,
  type Decision,
  decisionIn,
  type MockContext,
  type MockProvider,
  type Plan,
  pageAction,
  planAuthorize,
  planRetrieve,
} from "../provider";
import { actionRequired, declined, failed, NO_CURRENCY, succeeded, timedOut } from "../results";

// Shaped like a Stripe PaymentIntent with manual capture: amounts in the currency's minor unit, as TheHotel sends them
// (JPY is zero-decimal there too, so whole yen).
// The site's card form is a mock element that sends only a mock token; the real Payment Element replaces it.

const intentId = (key: string) => `pi_mock_${digest("card:pi", key).slice(0, 24)}`;
const chargeId = (intent: string) => `ch_mock_${digest("card:ch", intent).slice(0, 24)}`;
const refundId = (key: string) => `re_mock_${digest("card:re", key).slice(0, 24)}`;

function intent(id: string, charge: Charge, status: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    object: "payment_intent",
    amount: charge.amount,
    currency: charge.currency.toLowerCase(),
    capture_method: "manual",
    payment_method_types: ["card"],
    livemode: false,
    status,
    ...extra,
  };
}

const ERROR_CODES: Partial<Record<DeclineCode, string>> = {
  expired_card: "expired_card",
  incorrect_cvc: "incorrect_cvc",
  authentication_required: "authentication_required",
};

function declinedIntent(id: string, charge: Charge, code: DeclineCode, message: string): PaymentResult {
  return declined("authorize", code, message, id, {
    error: {
      type: "card_error",
      code: ERROR_CODES[code] ?? "card_declined",
      decline_code: code,
      message,
      payment_intent: intent(id, charge, "requires_payment_method"),
    },
  });
}

/** The provider's answer for an authorize it processed under `plan` (never a timeout). */
function answer(
  plan: Plan,
  input: { key: string; charge: Charge; decision: Decision | null },
  ctx: MockContext,
): PaymentResult | null {
  const id = intentId(input.key);
  const { charge } = input;
  const authorized = () =>
    succeeded({
      operation: "authorize",
      method: "card",
      status: "authorized",
      providerReference: id,
      ...charge,
      processedAt: ctx.now(),
      providerResponse: intent(id, charge, "requires_capture", {
        amount_capturable: charge.amount,
        latest_charge: chargeId(id),
      }),
    });
  if (plan === "action") {
    if (input.decision === "approve") return authorized();
    if (input.decision === "cancel") {
      return declinedIntent(id, charge, "authentication_required", "The 3-D Secure check was not completed.");
    }
    const action = pageAction("redirect", { method: "card", session: id, charge, key: input.key });
    if (action?.type !== "redirect") return null;
    return actionRequired(
      action,
      id,
      intent(id, charge, "requires_action", {
        next_action: { type: "redirect_to_url", redirect_to_url: { url: action.url } },
      }),
    );
  }
  if (isDecline(plan)) {
    return declinedIntent(id, charge, forcedDeclineCode(plan, "card_declined"), "Your card was declined.");
  }
  if (plan === "error") {
    return failed("authorize", "api_error", "The card network did not respond. Retry with the same key.", true, {
      error: { type: "api_error" },
    });
  }
  if (plan === "fatal") {
    return failed("authorize", "invalid_request_error", "The payment could not be created.", false, {
      error: { type: "invalid_request_error", code: "payment_intent_unexpected_state" },
    });
  }
  return authorized();
}

export const card: MockProvider = {
  method: "card",
  owns: (reference) => /^(pi|re)_mock_[0-9a-f]{24}$/.test(reference),
  returnQuery: (session, charge, decision) => ({
    payment_intent: session,
    redirect_status: decision === "approve" ? "succeeded" : "failed",
    mock_signature: signature("card", session, String(charge.amount), charge.currency, decision),
  }),

  async authorize(request, ctx) {
    const plan = await planAuthorize(ctx, request.idempotencyKey);
    // TODO: integrate real Stripe call (create and confirm a PaymentIntent, capture_method "manual", with the Payment Element's token)
    if (plan === "timeout" || plan === "charged_then_timeout") return timedOut("authorize", await ctx.timeout());
    await ctx.latency();
    const result = answer(plan, { key: request.idempotencyKey, charge: chargeOf(request), decision: null }, ctx);
    return result ?? failed("authorize", "invalid_request_error", "No booking for this key.", false, {});
  },

  async capture(request, ctx) {
    // TODO: integrate real Stripe call (capture the PaymentIntent)
    await ctx.latency();
    return succeeded({
      operation: "capture",
      method: "card",
      status: "captured",
      providerReference: request.providerReference,
      ...chargeOf(request),
      processedAt: ctx.now(),
      providerResponse: intent(request.providerReference, chargeOf(request), "succeeded", {
        amount_received: request.amount,
      }),
    });
  },

  async cancelAuthorization(request, ctx) {
    // TODO: integrate real Stripe call (cancel the PaymentIntent)
    await ctx.latency();
    return succeeded({
      operation: "cancel_authorization",
      method: "card",
      status: "cancelled",
      providerReference: request.providerReference,
      amount: 0,
      currency: NO_CURRENCY,
      processedAt: ctx.now(),
      providerResponse: { id: request.providerReference, object: "payment_intent", status: "canceled" },
    });
  },

  async refund(request, ctx) {
    // TODO: integrate real Stripe call (create a Refund for the PaymentIntent)
    await ctx.latency();
    const id = refundId(request.idempotencyKey);
    return succeeded({
      operation: "refund",
      method: "card",
      status: "refunded",
      providerReference: id,
      ...chargeOf(request),
      processedAt: ctx.now(),
      providerResponse: {
        id,
        object: "refund",
        amount: request.amount,
        currency: request.currency.toLowerCase(),
        payment_intent: request.providerReference,
        reason: request.reason === "guest_cancellation" ? "requested_by_customer" : null,
        status: "succeeded",
      },
    });
  },

  async retrieve(request, ctx) {
    // TODO: integrate real Stripe call (retrieve the PaymentIntent; after 3-D Secure, read its status)
    await ctx.latency();
    if (request.operation !== "authorize") return null;
    const plan = await planRetrieve(ctx, request.idempotencyKey, request.providerReference);
    if (plan === "unseen") return null;
    const charge = chargeOf(request);
    const decision = decisionIn(card, request.providerReturn, intentId(request.idempotencyKey), charge);
    return answer(plan, { key: request.idempotencyKey, charge, decision }, ctx);
  },
};
