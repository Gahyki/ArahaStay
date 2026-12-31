import type { DeclineCode } from "@gahyki/thehotel/payments";
import { digits, signature } from "../derive";
import { type Charge, chargeOf, decisionIn, type MockProvider, planAuthorize, planRetrieve } from "../provider";
import { failed, NO_CURRENCY, succeeded, timedOut } from "../results";
import { type WalletShapes, walletAnswer } from "./wallet";

// Shaped like Kakao Pay's online payment: "ready" answers a tid and a redirect URL, the guest comes back to the
// approval URL with a pg_token, and the "approve" call (tid + pg_token) charges at once. tid is the reference.

const tid = (key: string) => `T${digits(19, "kakao", key)}`;
// Kakao Pay hands the pg_token only to the approval URL: signed, so only its page can make one.
const pgToken = (session: string, charge: Charge) =>
  signature("kakao:pg_token", session, String(charge.amount), charge.currency).slice(0, 20);

const ERROR_CODES: Partial<Record<DeclineCode, number>> = {
  insufficient_funds: -782,
  limit_exceeded: -783,
  fraud_suspected: -797,
};

const shapes: WalletShapes = {
  method: "kakao_pay",
  actionType: "redirect",
  session: tid,
  opened: (session, _charge, link, now) => ({
    tid: session,
    next_redirect_pc_url: link,
    next_redirect_mobile_url: link,
    created_at: now.toISOString(),
  }),
  paid: (session, charge, now) => ({
    aid: `A${digits(19, "kakao:aid", session)}`,
    tid: session,
    cid: "TC0ONETIME",
    payment_method_type: "MONEY",
    amount: { total: charge.amount, tax_free: 0 },
    currency: charge.currency,
    approved_at: now.toISOString(),
  }),
  closed: (session) => ({ tid: session, status: "QUIT_PAYMENT" }),
  rejected: (session, code) => ({
    error_code: ERROR_CODES[code] ?? -780,
    error_message: "Payment was not approved.",
    extras: { method_result_code: "8000", tid: session },
  }),
  retryableError: { code: "-9798", message: "Kakao Pay is temporarily unavailable. Retry with the same tid." },
  // A request it refused as invalid: refused credentials would leave the outcome unknown (TheHotel's PaymentPort).
  fatalError: { code: "-2", message: "Kakao Pay rejected the request parameters." },
};

export const kakaoPay: MockProvider = {
  method: "kakao_pay",
  owns: (reference) => /^T\d{19}$/.test(reference),
  returnQuery: (session, charge, decision): Record<string, string> =>
    decision === "approve"
      ? { pg_token: pgToken(session, charge) }
      : {
          kakao_result: "cancel",
          tid: session,
          sig: signature("kakao_pay", session, String(charge.amount), charge.currency, decision),
        },

  async authorize(request, ctx) {
    const plan = await planAuthorize(ctx, request.idempotencyKey);
    // TODO: integrate real Kakao Pay call (POST /online/v1/payment/ready with approval_url, cancel_url and fail_url)
    if (plan === "timeout" || plan === "charged_then_timeout") return timedOut("authorize", await ctx.timeout());
    await ctx.latency();
    const input = { key: request.idempotencyKey, charge: chargeOf(request), decision: null };
    return (
      walletAnswer(shapes, plan, input, ctx) ??
      failed("authorize", shapes.fatalError.code, "No booking for this key.", false, {})
    );
  },

  async capture(request, ctx) {
    // TODO: integrate real Kakao Pay call (none needed: approve charges at once; confirm with /online/v1/payment/order)
    await ctx.latency();
    return succeeded({
      operation: "capture",
      method: "kakao_pay",
      status: "captured",
      providerReference: request.providerReference,
      ...chargeOf(request),
      processedAt: ctx.now(),
      providerResponse: { tid: request.providerReference, status: "SUCCESS_PAYMENT" },
    });
  },

  async cancelAuthorization(request, ctx) {
    // TODO: integrate real Kakao Pay call (an unapproved tid expires on its own; check it with /online/v1/payment/order)
    await ctx.latency();
    return succeeded({
      operation: "cancel_authorization",
      method: "kakao_pay",
      status: "cancelled",
      providerReference: request.providerReference,
      amount: 0,
      currency: NO_CURRENCY,
      processedAt: ctx.now(),
      providerResponse: { tid: request.providerReference, status: "QUIT_PAYMENT" },
    });
  },

  async refund(request, ctx) {
    // TODO: integrate real Kakao Pay call (POST /online/v1/payment/cancel with tid and cancel_amount)
    await ctx.latency();
    return succeeded({
      operation: "refund",
      method: "kakao_pay",
      status: "refunded",
      providerReference: request.providerReference,
      ...chargeOf(request),
      processedAt: ctx.now(),
      providerResponse: {
        tid: request.providerReference,
        status: "PART_CANCEL_PAYMENT",
        canceled_amount: { total: request.amount },
        canceled_at: ctx.now().toISOString(),
      },
    });
  },

  async retrieve(request, ctx) {
    // TODO: integrate real Kakao Pay call (POST /online/v1/payment/approve with tid and the return's pg_token)
    await ctx.latency();
    if (request.operation !== "authorize") return null;
    const plan = await planRetrieve(ctx, request.idempotencyKey, request.providerReference);
    if (plan === "unseen") return null;
    const charge = chargeOf(request);
    const decision = decisionIn(kakaoPay, request.providerReturn, tid(request.idempotencyKey), charge);
    return walletAnswer(shapes, plan, { key: request.idempotencyKey, charge, decision }, ctx);
  },
};
