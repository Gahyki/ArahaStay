import type { DeclineCode } from "@gahyki/thehotel/payments";
import { digits, signature } from "../derive";
import { chargeOf, decisionIn, type MockProvider, planAuthorize, planRetrieve } from "../provider";
import { failed, NO_CURRENCY, succeeded, timedOut } from "../results";
import { type WalletShapes, walletAnswer } from "./wallet";

// Shaped like WeChat Pay's Native payment: unifiedorder answers a code_url the guest scans, the merchant's
// out_trade_no is the reference, WeChat's transaction_id arrives once the guest pays, and it is paid at once.

const outTradeNo = (key: string) => `ASWXP${digits(20, "wechat", key)}`;
const transactionId = (session: string) => `4200${digits(24, "wechat:transaction", session)}`;

const ERR_CODES: Partial<Record<DeclineCode, string>> = {
  insufficient_funds: "NOTENOUGH",
  limit_exceeded: "PAY_LIMIT_EXCEEDED",
  fraud_suspected: "RISK_CONTROL",
};

const shapes: WalletShapes = {
  method: "wechat_pay",
  actionType: "qr",
  session: outTradeNo,
  opened: (session, charge, link) => ({
    return_code: "SUCCESS",
    result_code: "SUCCESS",
    trade_type: "NATIVE",
    out_trade_no: session,
    prepay_id: `wx${digits(26, "wechat:prepay", session)}`,
    code_url: link,
    total_fee: charge.amount,
    fee_type: charge.currency,
  }),
  paid: (session, charge, now) => ({
    return_code: "SUCCESS",
    result_code: "SUCCESS",
    trade_state: "SUCCESS",
    out_trade_no: session,
    transaction_id: transactionId(session),
    total_fee: charge.amount,
    fee_type: charge.currency,
    time_end: now.toISOString(),
  }),
  closed: (session) => ({
    return_code: "SUCCESS",
    result_code: "SUCCESS",
    trade_state: "CLOSED",
    out_trade_no: session,
  }),
  rejected: (session, code) => ({
    return_code: "SUCCESS",
    result_code: "FAIL",
    err_code: ERR_CODES[code] ?? "PAYERROR",
    out_trade_no: session,
  }),
  retryableError: { code: "SYSTEMERROR", message: "WeChat Pay had a system error. Retry with the same out_trade_no." },
  fatalError: { code: "PARAM_ERROR", message: "WeChat Pay rejected the request parameters." },
};

export const wechatPay: MockProvider = {
  method: "wechat_pay",
  owns: (reference) => /^ASWXP\d{20}(R\d{6})?$/.test(reference),
  returnQuery: (session, charge, decision) => ({
    out_trade_no: session,
    ...(decision === "approve"
      ? { transaction_id: transactionId(session), trade_state: "SUCCESS" }
      : { trade_state: "CLOSED" }),
    sign: signature("wechat_pay", session, String(charge.amount), charge.currency, decision),
  }),

  async authorize(request, ctx) {
    const plan = await planAuthorize(ctx, request.idempotencyKey);
    // TODO: integrate real WeChat Pay call (Native unifiedorder with out_trade_no and total_fee and fee_type; show code_url as QR)
    if (plan === "timeout" || plan === "charged_then_timeout") return timedOut("authorize", await ctx.timeout());
    await ctx.latency();
    const input = { key: request.idempotencyKey, charge: chargeOf(request), decision: null };
    return (
      walletAnswer(shapes, plan, input, ctx) ??
      failed("authorize", shapes.fatalError.code, "No booking for this key.", false, {})
    );
  },

  async capture(request, ctx) {
    // TODO: integrate real WeChat Pay call (none needed: a Native payment is paid at once; confirm with orderquery)
    await ctx.latency();
    return succeeded({
      operation: "capture",
      method: "wechat_pay",
      status: "captured",
      providerReference: request.providerReference,
      ...chargeOf(request),
      processedAt: ctx.now(),
      providerResponse: { return_code: "SUCCESS", trade_state: "SUCCESS", out_trade_no: request.providerReference },
    });
  },

  async cancelAuthorization(request, ctx) {
    // TODO: integrate real WeChat Pay call (closeorder for the unpaid out_trade_no)
    await ctx.latency();
    return succeeded({
      operation: "cancel_authorization",
      method: "wechat_pay",
      status: "cancelled",
      providerReference: request.providerReference,
      amount: 0,
      currency: NO_CURRENCY,
      processedAt: ctx.now(),
      providerResponse: { return_code: "SUCCESS", result_code: "SUCCESS", out_trade_no: request.providerReference },
    });
  },

  async refund(request, ctx) {
    // TODO: integrate real WeChat Pay call (refund with out_trade_no, out_refund_no and refund_fee)
    await ctx.latency();
    const session = request.providerReference.slice(0, 25);
    const outRefundNo = `${session}R${digits(6, "wechat:refund", request.idempotencyKey)}`;
    return succeeded({
      operation: "refund",
      method: "wechat_pay",
      status: "refunded",
      providerReference: outRefundNo,
      ...chargeOf(request),
      processedAt: ctx.now(),
      providerResponse: {
        return_code: "SUCCESS",
        result_code: "SUCCESS",
        out_trade_no: session,
        transaction_id: transactionId(session),
        out_refund_no: outRefundNo,
        refund_id: `50${digits(30, "wechat:refund-id", request.idempotencyKey)}`,
        refund_fee: request.amount,
      },
    });
  },

  async retrieve(request, ctx) {
    // TODO: integrate real WeChat Pay call (orderquery by out_trade_no; trade_state SUCCESS means paid)
    await ctx.latency();
    if (request.operation !== "authorize") return null;
    const plan = await planRetrieve(ctx, request.idempotencyKey, request.providerReference);
    if (plan === "unseen") return null;
    const session = outTradeNo(request.idempotencyKey);
    const charge = chargeOf(request);
    const decision = decisionIn(wechatPay, request.providerReturn, session, charge);
    return walletAnswer(shapes, plan, { key: request.idempotencyKey, charge, decision }, ctx);
  },
};
