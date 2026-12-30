import { DECLINE_CODES, type DeclineCode } from "@gahyki/thehotel/payments";

export const FORCE_HEADER = "x-mock-payment";

const SIMPLE = ["success", "decline", "timeout", "charged_then_timeout", "error", "fatal", "action"] as const;

/** What the next authorize answers, the first time the mock provider sees its idempotency key. */
export type ForcedOutcome = (typeof SIMPLE)[number] | `decline:${DeclineCode}`;

type Env = Readonly<Record<string, string | undefined>>;

/** Development only: an explicit opt-in, and never on a Vercel deployment. Not tied to NODE_ENV. */
export function controlsEnabled(env: Env): boolean {
  return env.MOCK_PAYMENT_CONTROLS === "1" && !env.VERCEL;
}

/** Unknown values are ignored (null), never guessed. */
export function parseForce(value: string | null | undefined): ForcedOutcome | null {
  if (!value) return null;
  if ((SIMPLE as readonly string[]).includes(value)) return value as ForcedOutcome;
  const code = value.startsWith("decline:") ? value.slice("decline:".length) : null;
  return code !== null && (DECLINE_CODES as readonly string[]).includes(code) ? (value as ForcedOutcome) : null;
}

export function forceFor(request: Request | null, env: Env): ForcedOutcome | null {
  return controlsEnabled(env) ? parseForce(request?.headers.get(FORCE_HEADER)) : null;
}

export function isDecline(outcome: string): boolean {
  return outcome === "decline" || outcome.startsWith("decline:");
}

/** The code of `decline:<code>`, else the provider's usual one. */
export function forcedDeclineCode(outcome: string, fallback: DeclineCode): DeclineCode {
  const code = outcome.startsWith("decline:") ? outcome.slice("decline:".length) : "";
  return (DECLINE_CODES as readonly string[]).includes(code) ? (code as DeclineCode) : fallback;
}
