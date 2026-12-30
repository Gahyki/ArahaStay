import type { PaymentPort } from "@gahyki/thehotel/payments";
import { controlsEnabled, forceFor } from "./force";
import { fileLedger } from "./ledger";
import { isMockLocale } from "./mock-provider/links";
import type { MockContext } from "./provider";
import { createRouter } from "./router";

// Mock card, Alipay, WeChat Pay and Kakao Pay adapters for TheHotel's PaymentPort; no real provider is called.
// This folder imports only @gahyki/thehotel/payments, React and Next (never "@/"), so it can become its own library.

type Env = Readonly<Record<string, string | undefined>>;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** How long a provider takes to answer, and how long the adapter waits before it gives up. */
export const MOCK_LATENCY_MS = { min: 300, max: 800 } as const;
export const MOCK_TIMEOUT_MS = 1_500;

export interface MockPaymentsOptions {
  request: Request | null;
  env: Env;
  /** Where forced outcomes are recorded; the OS temp directory by default. */
  ledgerDir?: string;
  sleep?: (ms: number) => Promise<void>;
  now?: () => Date;
}

export function createMockPayments(options: MockPaymentsOptions): PaymentPort {
  const wait = options.sleep ?? sleep;
  const now = options.now ?? (() => new Date());
  const { min, max } = MOCK_LATENCY_MS;
  const locale = options.request ? new URL(options.request.url).searchParams.get("locale") : null;
  const ctx: MockContext = {
    locale: isMockLocale(locale) ? locale : null,
    force: forceFor(options.request, options.env),
    ledger: controlsEnabled(options.env) ? fileLedger(options.ledgerDir) : null,
    latency: () => wait(min + Math.floor(Math.random() * (max - min + 1))),
    async timeout() {
      const started = now().getTime();
      await wait(MOCK_TIMEOUT_MS);
      return Math.max(MOCK_TIMEOUT_MS, now().getTime() - started);
    },
    now,
  };
  return createRouter(ctx);
}

/** The payment port for one API request (it may carry the development force switch), or for background jobs. */
export function paymentsFor(request: Request | null): PaymentPort {
  return createMockPayments({ request, env: process.env });
}

export { FORCE_HEADER, type ForcedOutcome } from "./force";
