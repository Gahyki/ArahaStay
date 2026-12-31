import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  type AuthorizeRequest,
  type PaymentResult,
  paymentIdempotencyKey,
  type RetrieveRequest,
} from "@gahyki/thehotel/payments";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMockPayments, MOCK_LATENCY_MS, MOCK_TIMEOUT_MS } from "./index";
import { type MockMethod, PAYMENT_METHODS } from "./methods";
import { readMockSession } from "./mock-provider/links";
import { providers } from "./router";

const BOOKING = "0b5c6a1e-3f7d-4c2a-9e1b-2d4f6a8c0e12";
const AMOUNT = 48_400;
const CHARGE = { amount: AMOUNT, currency: "JPY" };
const NOW = new Date("2027-04-10T03:00:00.000Z");
const key = (n = 1) => paymentIdempotencyKey(BOOKING, "authorize", n);

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "mock-ledger-test-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** One server instance's port for one request. Instances share nothing but the ledger directory. */
function port(options: { force?: string; locale?: string; env?: Record<string, string> } = {}) {
  const headers: Record<string, string> = options.force ? { "x-mock-payment": options.force } : {};
  const request = new Request(`http://127.0.0.1:4860/api/hotel/bookings?locale=${options.locale ?? "ja"}`, { headers });
  const sleep = vi.fn(async (_ms: number) => {});
  const payments = createMockPayments({
    request,
    env: options.env ?? { MOCK_PAYMENT_CONTROLS: "1" },
    ledgerDir: dir,
    sleep,
    now: () => NOW,
  });
  return Object.assign(payments, { sleep });
}

function authorize(method: MockMethod, n = 1): AuthorizeRequest {
  return {
    idempotencyKey: key(n),
    amount: AMOUNT,
    currency: "JPY",
    method,
    paymentToken: method === "card" ? "tok_mock_visa" : null,
    bookingReference: "AB12CD34",
    description: "Near Araha Beach, 2027-05-01 to 2027-05-03",
    customer: { email: "guest@example.com", name: "Yijun Lin", phoneE164: "+886912345678", ip: null },
    metadata: { bookingId: BOOKING, attemptNo: String(n), reference: "AB12CD34" },
  };
}

function retrieve(
  method: MockMethod,
  providerReference: string | null,
  providerReturn: Record<string, string> | null = null,
  n = 1,
): RetrieveRequest {
  return {
    idempotencyKey: key(n),
    operation: "authorize",
    providerReference,
    method,
    amount: AMOUNT,
    currency: "JPY",
    providerReturn,
  };
}

const reference = (result: PaymentResult | null) =>
  result && "providerReference" in result ? (result.providerReference as string | null) : null;
const without = (result: PaymentResult | null) => {
  if (result?.outcome !== "success") return result;
  const { processedAt: _ignored, providerResponse: _response, ...rest } = result;
  return rest;
};

const WALLETS = ["alipay", "wechat_pay", "kakao_pay"] as const;
const REFERENCE: Record<MockMethod, RegExp> = {
  card: /^pi_mock_[0-9a-f]{24}$/,
  alipay: /^ASALI\d{20}$/,
  wechat_pay: /^ASWXP\d{20}$/,
  kakao_pay: /^T\d{19}$/,
};

describe("default outcomes (no force switch)", () => {
  it("card authorizes a manual-capture payment intent for the whole amount", async () => {
    const result = await port().authorize(authorize("card"));
    expect(result).toMatchObject({
      outcome: "success",
      operation: "authorize",
      status: "authorized",
      amount: AMOUNT,
      currency: "JPY",
    });
    expect(reference(result)).toMatch(REFERENCE.card);
    expect(result.outcome === "success" && result.providerResponse).toMatchObject({
      object: "payment_intent",
      status: "requires_capture",
      capture_method: "manual",
      currency: "jpy",
      amount: AMOUNT,
      amount_capturable: AMOUNT,
    });
  });

  it.each(WALLETS)(
    "%s sends the guest to the stand-in provider page on this site, with no locale whatever the call's",
    async (method) => {
      const result = await port({ locale: "zh-TW" }).authorize(authorize(method));
      expect(result.outcome).toBe("action_required");
      if (result.outcome !== "action_required") return;
      expect(result.providerReference).toMatch(REFERENCE[method]);
      const link = result.action.type === "redirect" ? result.action.url : result.action.data;
      expect(result.action.type).toBe(method === "wechat_pay" ? "qr" : "redirect");
      const url = new URL(link, "http://site.invalid");
      expect(link.startsWith("/")).toBe(true);
      expect(link.startsWith("//")).toBe(false);
      expect(url.pathname).toBe(`/mock-pay/${method}`);
      expect(readMockSession(method, Object.fromEntries(url.searchParams))).toEqual({
        method,
        session: result.providerReference,
        amount: AMOUNT,
        currency: "JPY",
        bookingId: BOOKING,
      });
    },
  );

  it.each(PAYMENT_METHODS)("%s answers in the request's currency, never assuming yen", async (method) => {
    const usd = { ...authorize(method), amount: 12_345, currency: "USD" };
    const result = await port({ force: "success" }).authorize(usd);
    expect(result).toMatchObject({ outcome: "success", amount: 12_345, currency: "USD" });
    const fields = JSON.stringify(result.outcome === "success" ? result.providerResponse : null);
    expect(fields).toMatch(/"(usd|USD)"/);
    expect(fields).not.toMatch(/jpy|JPY/);
  });

  it("names provider fields the way each provider does", async () => {
    const answers = Object.fromEntries(
      await Promise.all(WALLETS.map(async (method) => [method, await port().authorize(authorize(method))] as const)),
    );
    expect(answers.alipay).toMatchObject({
      providerResponse: { method: "alipay.trade.page.pay", total_amount: String(AMOUNT), trans_currency: "JPY" },
    });
    expect(answers.wechat_pay).toMatchObject({ providerResponse: { trade_type: "NATIVE", total_fee: AMOUNT } });
    expect(answers.wechat_pay).toMatchObject({
      providerResponse: { code_url: expect.stringMatching(/^\/mock-pay\/wechat_pay\?/) },
    });
    expect(answers.kakao_pay).toMatchObject({ providerResponse: { tid: reference(answers.kakao_pay ?? null) } });
  });

  it("the background port (no request) answers what the guest's request answered", async () => {
    const background = createMockPayments({ request: null, env: {}, sleep: async () => {}, now: () => NOW });
    const result = await background.authorize(authorize("alipay"));
    expect(result).toEqual(await port({ locale: "ko" }).authorize(authorize("alipay")));
    expect(result.outcome === "action_required" && result.action).toMatchObject({
      type: "redirect",
      url: expect.stringMatching(/^\/mock-pay\/alipay\?/),
    });
  });

  it("answers within the provider's usual 300 to 800 ms", async () => {
    const payments = port();
    await payments.authorize(authorize("card"));
    const waited = payments.sleep.mock.calls.map(([ms]) => ms);
    expect(waited).toHaveLength(1);
    expect(waited[0]).toBeGreaterThanOrEqual(MOCK_LATENCY_MS.min);
    expect(waited[0]).toBeLessThanOrEqual(MOCK_LATENCY_MS.max);
  });
});

describe("the same idempotency key", () => {
  it.each(PAYMENT_METHODS)("%s: a replay on another instance answers what the first call answered", async (method) => {
    const first = await port().authorize(authorize(method));
    const replay = await port().authorize(authorize(method));
    expect(without(replay)).toEqual(without(first));
    const other = await port().authorize(authorize(method, 2));
    expect(reference(other)).not.toBe(reference(first));
  });

  it.each(PAYMENT_METHODS)("%s: a forced outcome is replayed without the header, on any instance", async (method) => {
    const first = await port({ force: "decline:limit_exceeded" }).authorize(authorize(method));
    expect(first).toMatchObject(
      method === "card" ? { outcome: "declined", declineCode: "limit_exceeded" } : { outcome: "action_required" },
    );
    expect(await port().authorize(authorize(method))).toEqual(first);
    expect(await port({ force: "success" }).authorize(authorize(method))).toEqual(first);
  });

  it("retrieve from any caller gives the open action TheHotel already stored, so it never changes", async () => {
    const background = createMockPayments({ request: null, env: {}, sleep: async () => {}, now: () => NOW });
    for (const method of WALLETS) {
      const opened = await port({ locale: "ko" }).authorize(authorize(method));
      expect(await port({ locale: "zh-CN" }).retrieve(retrieve(method, reference(opened)))).toEqual(opened);
      expect(await background.retrieve(retrieve(method, reference(opened)))).toEqual(opened);
    }
  });
});

describe("forced outcomes", () => {
  it.each(PAYMENT_METHODS)("%s: success", async (method) => {
    const result = await port({ force: "success" }).authorize(authorize(method));
    expect(result).toMatchObject({
      outcome: "success",
      status: method === "card" ? "authorized" : "captured",
      amount: AMOUNT,
      currency: "JPY",
      method,
    });
    expect(reference(result)).toMatch(REFERENCE[method]);
  });

  it("card: decline uses the provider's usual code; decline:<code> picks one", async () => {
    const plain = await port({ force: "decline" }).authorize(authorize("card", 1));
    expect(plain).toMatchObject({ outcome: "declined", declineCode: "card_declined" });
    expect(reference(plain)).toMatch(REFERENCE.card);
    const coded = await port({ force: "decline:fraud_suspected" }).authorize(authorize("card", 2));
    expect(coded).toMatchObject({ outcome: "declined", declineCode: "fraud_suspected" });
  });

  it.each(WALLETS)("%s: a decline comes when the guest approves on the wallet's page, not before", async (method) => {
    for (const [n, force, code] of [
      [1, "decline", "insufficient_funds"],
      [2, "decline:fraud_suspected", "fraud_suspected"],
    ] as const) {
      const opened = await port({ force }).authorize(authorize(method, n));
      expect(opened.outcome).toBe("action_required");
      const session = reference(opened);
      expect(session).toMatch(REFERENCE[method]);
      const query = (decision: "approve" | "cancel") =>
        providers[method].returnQuery(session as string, CHARGE, decision);
      expect(await port().retrieve(retrieve(method, session, null, n))).toEqual(opened);
      expect(await port().retrieve(retrieve(method, session, query("approve"), n))).toMatchObject({
        outcome: "declined",
        declineCode: code,
        providerReference: session,
      });
      expect(await port().retrieve(retrieve(method, session, query("cancel"), n))).toMatchObject({
        outcome: "declined",
        declineCode: "wallet_cancelled",
      });
    }
  });

  it.each(PAYMENT_METHODS)(
    "%s: timeout gives up after the adapter's timeout; the provider never processed it",
    async (method) => {
      const payments = port({ force: "timeout" });
      const result = await payments.authorize(authorize(method));
      expect(result).toEqual({ outcome: "timeout", operation: "authorize", elapsedMs: MOCK_TIMEOUT_MS });
      expect(payments.sleep).toHaveBeenCalledWith(MOCK_TIMEOUT_MS);
      expect(await port().retrieve(retrieve(method, null))).toBeNull();
      // TheHotel then sends the same key again: processed normally now, even with the header still on.
      const resent = await port({ force: "timeout" }).authorize(authorize(method));
      expect(resent.outcome).toBe(method === "card" ? "success" : "action_required");
      expect(without(await port().authorize(authorize(method)))).toEqual(without(resent));
    },
  );

  it("card: charged_then_timeout is charged, and a retrieve on another instance reports it", async () => {
    expect((await port({ force: "charged_then_timeout" }).authorize(authorize("card"))).outcome).toBe("timeout");
    const found = await port().retrieve(retrieve("card", null));
    expect(found).toMatchObject({ outcome: "success", status: "authorized" });
    expect(reference(found)).toMatch(REFERENCE.card);
    expect(without(await port().authorize(authorize("card")))).toEqual(without(found));
  });

  it.each(WALLETS)(
    "%s: charged_then_timeout made the order, so a retrieve on another instance finds it open for the guest",
    async (method) => {
      expect((await port({ force: "charged_then_timeout" }).authorize(authorize(method))).outcome).toBe("timeout");
      const found = await port().retrieve(retrieve(method, null));
      expect(found?.outcome).toBe("action_required");
      const session = reference(found);
      expect(session).toMatch(REFERENCE[method]);
      expect(await port().authorize(authorize(method))).toEqual(found);
      const approve = providers[method].returnQuery(session as string, CHARGE, "approve");
      expect(await port().retrieve(retrieve(method, session, approve))).toMatchObject({
        outcome: "success",
        status: "captured",
      });
    },
  );

  it.each(PAYMENT_METHODS)("%s: error is retryable and unprocessed; the same key then goes through", async (method) => {
    const result = await port({ force: "error" }).authorize(authorize(method));
    expect(result).toMatchObject({ outcome: "error", retryable: true });
    expect(await port().retrieve(retrieve(method, null))).toBeNull();
    expect((await port({ force: "error" }).authorize(authorize(method))).outcome).not.toBe("error");
  });

  it.each(PAYMENT_METHODS)("%s: fatal is a final, non-retryable error, replayed as such", async (method) => {
    const result = await port({ force: "fatal" }).authorize(authorize(method));
    expect(result).toMatchObject({ outcome: "error", retryable: false });
    expect(await port().authorize(authorize(method))).toEqual(result);
    // The provider refused the request, so it has no record of it; the key sent again gets the refusal.
    expect(await port().retrieve(retrieve(method, null))).toBeNull();
  });

  it("action makes the card ask for 3-D Secure on the stand-in page", async () => {
    const result = await port({ force: "action", locale: "ko" }).authorize(authorize("card"));
    expect(result).toMatchObject({ outcome: "action_required", action: { type: "redirect" } });
    expect(result.outcome === "action_required" && result.action.type === "redirect" && result.action.url).toMatch(
      /^\/mock-pay\/card\?/,
    );
    expect(result.outcome === "action_required" && result.providerResponse).toMatchObject({
      status: "requires_action",
      next_action: { type: "redirect_to_url" },
    });
  });

  it.each(WALLETS)("action on %s is its usual flow", async (method) => {
    const forced = await port({ force: "action" }).authorize(authorize(method, 1));
    const usual = await port().authorize(authorize(method, 2));
    expect(forced.outcome).toBe("action_required");
    expect(usual.outcome).toBe("action_required");
  });
});

describe("the guest's decision on the provider page", () => {
  async function opened(method: MockMethod) {
    const result = await port({ force: method === "card" ? "action" : undefined }).authorize(authorize(method));
    const session = reference(result) as string;
    return {
      result,
      session,
      query: (decision: "approve" | "cancel") => providers[method].returnQuery(session, CHARGE, decision),
    };
  }

  it.each(PAYMENT_METHODS)("%s: Approve's return query settles it as paid, on any instance", async (method) => {
    const { session, query } = await opened(method);
    const paid = await port().retrieve(retrieve(method, session, query("approve")));
    expect(paid).toMatchObject({
      outcome: "success",
      status: method === "card" ? "authorized" : "captured",
      providerReference: session,
      amount: AMOUNT,
      currency: "JPY",
    });
  });

  it.each(PAYMENT_METHODS)("%s: Cancel's return query is a decline", async (method) => {
    const { session, query } = await opened(method);
    expect(await port().retrieve(retrieve(method, session, query("cancel")))).toMatchObject({
      outcome: "declined",
      declineCode: method === "card" ? "authentication_required" : "wallet_cancelled",
      providerReference: session,
    });
  });

  it.each(PAYMENT_METHODS)(
    "%s: a return that does not match this session and amount changes nothing",
    async (method) => {
      const { result, session } = await opened(method);
      const forged = providers[method].returnQuery(session, { ...CHARGE, amount: AMOUNT + 1 }, "approve");
      const tampered = { ...providers[method].returnQuery(session, CHARGE, "approve") };
      const [first] = Object.keys(tampered) as [string];
      tampered[first] = `${tampered[first]}x`;
      for (const providerReturn of [forged, tampered, {}]) {
        expect(await port().retrieve(retrieve(method, session, providerReturn))).toEqual(result);
      }
    },
  );

  it.each(PAYMENT_METHODS)(
    "%s: only the server's secret signs a return, so knowing the booking id is not enough to make one",
    async (method) => {
      const { result, session, query } = await opened(method);
      vi.stubEnv("HOTEL_CLIENT_KEY_SECRET", "a-guess-at-the-site-secret-000000000000");
      const guessed = [query("approve"), query("cancel")];
      vi.unstubAllEnvs();
      for (const providerReturn of guessed) {
        expect(await port().retrieve(retrieve(method, session, providerReturn))).toEqual(result);
      }
    },
  );

  it("a card payment without 3-D Secure that TheHotel asks about by reference is authorized", async () => {
    const result = await port().authorize(authorize("card"));
    expect(without(await port().retrieve(retrieve("card", reference(result))))).toEqual(without(result));
  });
});

describe("capture, refund and cancel go to the adapter of their method", () => {
  it.each(PAYMENT_METHODS)("%s", async (method) => {
    const payments = port();
    const paid = await payments.authorize(authorize(method));
    const ref = reference(paid) as string;
    const follow = { ...CHARGE, method, providerReference: ref };
    const capture = await payments.capture({ idempotencyKey: paymentIdempotencyKey(BOOKING, "capture", 1), ...follow });
    expect(capture).toMatchObject({ outcome: "success", status: "captured", method, providerReference: ref });
    const refund = await payments.refund({
      idempotencyKey: paymentIdempotencyKey(BOOKING, "refund", 1),
      ...follow,
      amount: 24_200,
      reason: "admin_cancellation",
    });
    expect(refund).toMatchObject({ outcome: "success", status: "refunded", method, amount: 24_200, currency: "JPY" });
    expect(providers[method].owns(reference(refund) as string)).toBe(true);
    const replay = await port().refund({
      idempotencyKey: paymentIdempotencyKey(BOOKING, "refund", 1),
      ...follow,
      amount: 24_200,
      reason: "admin_cancellation",
    });
    expect(reference(replay)).toBe(reference(refund));
    const cancel = await payments.cancelAuthorization({
      idempotencyKey: paymentIdempotencyKey(BOOKING, "cancel_authorization", 1),
      method,
      providerReference: ref,
    });
    // A cancel moves no money, and its request names no currency.
    expect(cancel).toMatchObject({ outcome: "success", status: "cancelled", method, amount: 0, currency: "XXX" });
  });

  it("follow-ups the provider never answered are unseen, so TheHotel sends the same key again", async () => {
    const ask = (operation: "capture" | "refund" | "cancel_authorization") =>
      port().retrieve({
        idempotencyKey: paymentIdempotencyKey(BOOKING, operation, 1),
        operation,
        providerReference: "pi_mock_0123456789abcdef01234567",
        method: "card",
        ...CHARGE,
        providerReturn: null,
      });
    for (const operation of ["capture", "refund", "cancel_authorization"] as const)
      expect(await ask(operation)).toBeNull();
  });

  it.each(PAYMENT_METHODS)("%s settles the demo seed's fixture payments", async (method) => {
    const fixture = { ...CHARGE, method, providerReference: "fixture_7" };
    const results = [
      await port().capture({ idempotencyKey: paymentIdempotencyKey(BOOKING, "capture", 1), ...fixture }),
      await port().refund({
        idempotencyKey: paymentIdempotencyKey(BOOKING, "refund", 1),
        ...fixture,
        amount: 30_000,
        reason: "admin_cancellation",
      }),
      await port().cancelAuthorization({
        idempotencyKey: paymentIdempotencyKey(BOOKING, "cancel_authorization", 1),
        method,
        providerReference: "fixture_7",
      }),
    ];
    expect(results.map((result) => [result.outcome, result.outcome === "success" && result.method])).toEqual([
      ["success", method],
      ["success", method],
      ["success", method],
    ]);
    expect(results[1]).toMatchObject({ status: "refunded", amount: 30_000, currency: "JPY" });
  });

  it.each(PAYMENT_METHODS)("%s refuses a reference it never handed out, without retrying", async (method) => {
    const payments = port();
    // References the other adapters handed out.
    const others: string[] = [];
    for (const [n, other] of PAYMENT_METHODS.filter((each) => each !== method).entries()) {
      others.push(reference(await payments.authorize(authorize(other, n + 2))) as string);
    }
    for (const providerReference of [...others, "ch_someone_else", "fixture_", "fixture_7x", ""]) {
      const unknown = { ...CHARGE, method, providerReference };
      const results = [
        await payments.capture({ idempotencyKey: "k1", ...unknown }),
        await payments.refund({ idempotencyKey: "k2", ...unknown, reason: "other" }),
        await payments.cancelAuthorization({ idempotencyKey: "k3", method, providerReference }),
      ];
      for (const result of results)
        expect(result).toMatchObject({ outcome: "error", errorCode: "resource_missing", retryable: false });
    }
  });
});

describe("the force switch", () => {
  it.each([
    ["MOCK_PAYMENT_CONTROLS unset", {}],
    ["MOCK_PAYMENT_CONTROLS=true", { MOCK_PAYMENT_CONTROLS: "true" }],
    ["MOCK_PAYMENT_CONTROLS=0", { MOCK_PAYMENT_CONTROLS: "0" }],
    ["NODE_ENV=development alone", { NODE_ENV: "development" }],
    ["on Vercel", { MOCK_PAYMENT_CONTROLS: "1", VERCEL: "1" }],
  ])("is ignored with %s, and nothing is written down", async (_name, env) => {
    const result = await port({ force: "decline", env }).authorize(authorize("card"));
    expect(result).toMatchObject({ outcome: "success", status: "authorized" });
    expect(await port({ force: "timeout", env }).authorize(authorize("alipay", 2))).toMatchObject({
      outcome: "action_required",
    });
    expect(await port().authorize(authorize("card"))).toMatchObject({ outcome: "success" });
  });

  it.each(["explode", "SUCCESS", "decline:", "decline:nope", " success", "timeout,success"])(
    "ignores the unknown value %j",
    async (force) => {
      expect(await port({ force }).authorize(authorize("card"))).toMatchObject({
        outcome: "success",
        status: "authorized",
      });
    },
  );
});
