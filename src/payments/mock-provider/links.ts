import { signature } from "../derive";
import { isMockMethod, type MockMethod } from "../methods";

export const MOCK_LOCALES = ["en", "zh-CN", "zh-TW", "ja", "ko"] as const;
export type MockLocale = (typeof MOCK_LOCALES)[number];

export function isMockLocale(value: unknown): value is MockLocale {
  return typeof value === "string" && (MOCK_LOCALES as readonly string[]).includes(value);
}

/** An open payment at the stand-in provider: what its page shows and where it sends the guest back. */
export interface MockSession {
  method: MockMethod;
  /** The provider reference of the open payment. */
  session: string;
  /** In minor units of currency. */
  amount: number;
  currency: string;
  bookingId: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE = /^[A-Za-z0-9_-]{1,64}$/;

const CURRENCY = /^[A-Z]{3}$/;

const linkSignature = (s: MockSession) =>
  signature("link", s.method, s.session, String(s.amount), s.currency, s.bookingId);

/**
 * A same-site path to the provider page, with no locale: the site's proxy adds the guest's (the locale cookie of
 * the last page they opened, else Accept-Language), so every caller builds the same path for the same payment.
 */
export function mockPagePath(session: MockSession): string {
  const query = new URLSearchParams({
    session: session.session,
    amount: String(session.amount),
    currency: session.currency,
    booking: session.bookingId,
    sig: linkSignature(session),
  });
  return `/mock-pay/${session.method}?${query}`;
}

type SearchParams = Readonly<Record<string, string | string[] | undefined>>;

/** The session a provider page link carries, or null when the link is malformed or was altered. */
export function readMockSession(method: string, params: SearchParams): MockSession | null {
  const one = (name: string) => (typeof params[name] === "string" ? params[name] : undefined);
  const [session, amount, currency, bookingId, sig] = ["session", "amount", "currency", "booking", "sig"].map(one);
  if (!isMockMethod(method)) return null;
  if (!session || !SAFE.test(session)) return null;
  if (!bookingId || !UUID.test(bookingId) || !amount || !/^[1-9]\d{0,9}$/.test(amount)) return null;
  if (!currency || !CURRENCY.test(currency)) return null;
  const parsed: MockSession = { method, session, amount: Number(amount), currency, bookingId };
  return sig === linkSignature(parsed) ? parsed : null;
}

/** Where the provider sends the guest back: the site's return page, with the provider's query. */
export function returnPath(locale: MockLocale, bookingId: string): string {
  return `/${locale}/book/return/${bookingId}`;
}
