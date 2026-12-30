import type { DeclineCode } from "@gahyki/thehotel/payments";
import { digits, signature } from "../derive";
import { decisionIn, type MockProvider, planAuthorize, planRetrieve } from "../provider";
import { failed, succeeded, timedOut } from "../results";
import { type WalletShapes, walletAnswer } from "./wallet";

// Shaped like Alipay's page payment (alipay.trade.page.pay): the merchant's out_trade_no is the reference,
// Alipay's trade_no arrives once the guest pays, and the trade is paid at once (no separate capture).

const outTradeNo = (key: string) => `ASALI${digits(20, "alipay", key)}`;
const tradeNo = (session: string) => digits(28, "alipay:trade", session);

const SUB_CODES: Partial<Record<DeclineCode, string>> = {
  insufficient_funds: "ACQ.BUYER_BALANCE_NOT_ENOUGH",
  limit_exceeded: "ACQ.BUYER_PAYMENT_AMOUNT_DAY_LIMIT_ERROR",
  fraud_suspected: "ACQ.PAYMENT_REQUEST_HAS_RISK",
};

const shapes: WalletShapes = {
  method: "alipay",
  actionType: "redirect",
  session: outTradeNo,
  opened: (session, amountYen, link) => ({
    method: "alipay.trade.page.pay",
    out_trade_no: session,
    total_amount: String(amountYen),
    trans_currency: "JPY",
    product_code: "FAST_INSTANT_TRADE_PAY",
    page_url: link,
  }),
  paid: (session, amountYen, now) => ({
    code: "10000",
    msg: "Success",
    trade_status: "TRADE_SUCCESS",
    out_trade_no: session,
    trade_no: tradeNo(session),
    total_amount: String(amountYen),
    trans_currency: "JPY",
    send_pay_date: now.toISOString(),
  }),
  closed: (session) => ({ code: "10000", msg: "Success", trade_status: "TRADE_CLOSED", out_trade_no: session }),
  rejected: (session, code) => ({
    code: "40004",
    msg: "Business Failed",
    sub_code: SUB_CODES[code] ?? "ACQ.PAYMENT_FAIL",
    out_trade_no: session,
  }),
  retryableError: { code: "ACQ.SYSTEM_ERROR", message: "Alipay had a system error. Retry with the same out_trade_no." },
  fatalError: { code: "ACQ.INVALID_PARAMETER", message: "Alipay rejected the request parameters." },
};

export const alipay: MockProvider = {
  method: "alipay",
  owns: (reference) => /^ASALI\d{20}(R\d{6})?$/.test(reference),
  returnQuery: (session, amountYen, decision): Record<string, string> =>
    decision === "approve"
      ? {
          method: "alipay.trade.page.pay.return",
          out_trade_no: session,
          trade_no: tradeNo(session),
          total_amount: String(amountYen),
          sign_type: "RSA2",
          sign: signature("alipay", session, String(amountYen), decision),
        }
      : {
          out_trade_no: session,
          trade_status: "TRADE_CLOSED",
          sign_type: "RSA2",
          sign: signature("alipay", session, String(amountYen), decision),
        },

  async authorize(request, ctx) {
    const plan = await planAuthorize(ctx, request.idempotencyKey);
    // TODO: integrate real Alipay call (alipay.trade.page.pay with out_trade_no, total_amount in JPY and return_url)
    if (plan === "timeout" || plan === "charged_then_timeout") return timedOut("authorize", await ctx.timeout());
    await ctx.latency();
    const input = { key: request.idempotencyKey, amountYen: request.amountYen, decision: null };
    return (
      walletAnswer(shapes, plan, input, ctx) ??
      failed("authorize", shapes.fatalError.code, "No booking for this key.", false, {})
    );
  },

  async capture(request, ctx) {
    // TODO: integrate real Alipay call (none needed: a page payment is paid at once; confirm with alipay.trade.query)
    await ctx.latency();
    return succeeded({
      operation: "capture",
      method: "alipay",
      status: "captured",
      providerReference: request.providerReference,
      amountYen: request.amountYen,
      processedAt: ctx.now(),
      providerResponse: {
        code: "10000",
        msg: "Success",
        trade_status: "TRADE_SUCCESS",
        out_trade_no: request.providerReference,
      },
    });
  },

  async cancelAuthorization(request, ctx) {
    // TODO: integrate real Alipay call (alipay.trade.close for the unpaid out_trade_no)
    await ctx.latency();
    return succeeded({
      operation: "cancel_authorization",
      method: "alipay",
      status: "cancelled",
      providerReference: request.providerReference,
      amountYen: 0,
      processedAt: ctx.now(),
      providerResponse: { code: "10000", msg: "Success", out_trade_no: request.providerReference },
    });
  },

  async refund(request, ctx) {
    // TODO: integrate real Alipay call (alipay.trade.refund with out_trade_no, refund_amount and out_request_no)
    await ctx.latency();
    const session = request.providerReference.slice(0, 25);
    const outRequestNo = `${session}R${digits(6, "alipay:refund", request.idempotencyKey)}`;
    return succeeded({
      operation: "refund",
      method: "alipay",
      status: "refunded",
      providerReference: outRequestNo,
      amountYen: request.amountYen,
      processedAt: ctx.now(),
      providerResponse: {
        code: "10000",
        msg: "Success",
        out_trade_no: session,
        trade_no: tradeNo(session),
        out_request_no: outRequestNo,
        refund_fee: String(request.amountYen),
        fund_change: "Y",
      },
    });
  },

  async retrieve(request, ctx) {
    // TODO: integrate real Alipay call (alipay.trade.query by out_trade_no; verify the return's RSA2 sign first)
    await ctx.latency();
    if (request.operation !== "authorize") return null;
    const plan = await planRetrieve(ctx, request.idempotencyKey, request.providerReference);
    if (plan === "unseen") return null;
    const session = outTradeNo(request.idempotencyKey);
    const decision = decisionIn(alipay, request.providerReturn, session, request.amountYen);
    return walletAnswer(shapes, plan, { key: request.idempotencyKey, amountYen: request.amountYen, decision }, ctx);
  },
};
