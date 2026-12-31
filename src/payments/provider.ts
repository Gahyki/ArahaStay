import type {
  AuthorizeRequest,
  CancelAuthorizationRequest,
  CaptureRequest,
  PaymentAction,
  PaymentResult,
  ProviderReturn,
  RefundRequest,
  RetrieveRequest,
} from "@gahyki/thehotel/payments";
import { paymentIdempotencyKey } from "@gahyki/thehotel/payments";
import type { ForcedOutcome } from "./force";
import type { Ledger } from "./ledger";
import type { MockMethod } from "./methods";
import { mockPagePath } from "./mock-provider/links";

/** One request's view of the mock provider. */
export interface MockContext {
  /** The force switch on this request; always null unless MOCK_PAYMENT_CONTROLS=1. */
  force: ForcedOutcome | null;
  /** Forced outcomes by idempotency key; null unless MOCK_PAYMENT_CONTROLS=1. */
  ledger: Ledger | null;
  /** A provider's usual response time. */
  latency(): Promise<void>;
  /** Waits until the adapter gives up on a provider that does not answer; resolves the time waited. */
  timeout(): Promise<number>;
  now(): Date;
}

export type Decision = "approve" | "cancel";

/** What a request charges: minor units of its currency, both as TheHotel sends them (the booking's). */
export interface Charge {
  amount: number;
  currency: string;
}

export function chargeOf(request: Charge): Charge {
  return { amount: request.amount, currency: request.currency };
}

export interface MockProvider {
  method: MockMethod;
  /** True for the provider references this adapter hands out; a capture, refund or cancel of another is refused. */
  owns(reference: string): boolean;
  /** The query the provider sends the guest back with, after Approve or Cancel on its page. */
  returnQuery(session: string, charge: Charge, decision: Decision): Record<string, string>;
  authorize(request: AuthorizeRequest, ctx: MockContext): Promise<PaymentResult>;
  capture(request: CaptureRequest, ctx: MockContext): Promise<PaymentResult>;
  cancelAuthorization(request: CancelAuthorizationRequest, ctx: MockContext): Promise<PaymentResult>;
  refund(request: RefundRequest, ctx: MockContext): Promise<PaymentResult>;
  retrieve(request: RetrieveRequest, ctx: MockContext): Promise<PaymentResult | null>;
}

/** What an authorize does: the provider's normal behaviour, or a forced outcome. */
export type Plan = ForcedOutcome | "default";

/**
 * A forced outcome applies the first time the provider sees the key and is replayed after that. A forced timeout
 * or error means the provider never processed the request, so sending the key again processes it normally; after
 * charged_then_timeout it did, so sending it again answers what it made of it: a card's charge, a wallet's open order.
 */
export async function planAuthorize(ctx: MockContext, key: string): Promise<Plan> {
  const claimed = ctx.ledger ? await ctx.ledger.claim(key, ctx.force) : null;
  if (!claimed) return "default";
  if (claimed.fresh) return claimed.outcome;
  const normalAfter: readonly string[] = ["timeout", "error", "charged_then_timeout"];
  return normalAfter.includes(claimed.outcome) ? "default" : claimed.outcome;
}

/**
 * "unseen": the provider has no record of the key (retrieve answers null and TheHotel sends it again). A forced
 * timeout, error or fatal refusal never processed the request, so it leaves no record: retrieve never answers an error,
 * which TheHotel would not take as the provider's record anyway.
 */
export async function planRetrieve(ctx: MockContext, key: string, reference: string | null): Promise<Plan | "unseen"> {
  const forced = ctx.ledger ? await ctx.ledger.read(key) : null;
  if (forced && forced !== "timeout" && forced !== "error" && forced !== "fatal") return forced;
  return reference === null ? "unseen" : "default";
}

/** The guest's decision on the provider page, when the return query is genuine for this session and charge. */
export function decisionIn(
  provider: Pick<MockProvider, "returnQuery">,
  providerReturn: ProviderReturn | null,
  session: string,
  charge: Charge,
): Decision | null {
  if (!providerReturn) return null;
  for (const decision of ["approve", "cancel"] as const) {
    const expected = provider.returnQuery(session, charge, decision);
    if (Object.entries(expected).every(([name, value]) => providerReturn[name] === value)) return decision;
  }
  return null;
}

/** The booking an authorize key belongs to; keys are TheHotel's paymentIdempotencyKey(bookingId, operation, n). */
export function bookingIdOf(key: string): string | null {
  const match = /([0-9a-f-]{36}):authorize:([1-9]\d*)$/.exec(key);
  if (!match?.[1] || !match[2]) return null;
  return paymentIdempotencyKey(match[1], "authorize", Number(match[2])) === key ? match[1] : null;
}

/**
 * The guest's way to the stand-in provider page. It depends only on the key and the payment, never on who asks
 * (the guest's request or the background resolver), so TheHotel keeps the action it stored. Null when the key
 * names no booking.
 */
export function pageAction(
  type: PaymentAction["type"],
  input: { method: MockMethod; session: string; charge: Charge; key: string },
): PaymentAction | null {
  const bookingId = bookingIdOf(input.key);
  if (!bookingId) return null;
  const path = mockPagePath({ method: input.method, session: input.session, ...input.charge, bookingId });
  return type === "redirect" ? { type, url: path } : { type, data: path };
}
