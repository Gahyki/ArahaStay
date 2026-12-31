import type { DeclineCode, PaymentResult } from "@gahyki/thehotel/payments";
import { forcedDeclineCode, isDecline } from "../force";
import type { MockMethod } from "../methods";
import { type Charge, type Decision, type MockContext, type Plan, pageAction } from "../provider";
import { actionRequired, declined, failed, succeeded } from "../results";

type Body = Record<string, unknown>;

/** What one wallet's API answers, in its own field names. */
export interface WalletShapes {
  method: MockMethod;
  /** A redirect to the wallet's page, or a QR code the guest scans. */
  actionType: "redirect" | "qr";
  /** The payment's id at the wallet, derived from the idempotency key. */
  session(key: string): string;
  opened(session: string, charge: Charge, link: string, now: Date): Body;
  paid(session: string, charge: Charge, now: Date): Body;
  closed(session: string): Body;
  rejected(session: string, code: DeclineCode): Body;
  retryableError: { code: string; message: string };
  fatalError: { code: string; message: string };
}

/**
 * The wallet's answer to an authorize it processed under `plan` (never a timeout). Wallets cannot reserve money:
 * the guest approves on the wallet's page and is charged at once ('captured'), or cancels there (wallet_cancelled).
 * A forced decline also happens there, when the guest approves; after charged_then_timeout the order is open.
 */
export function walletAnswer(
  shapes: WalletShapes,
  plan: Plan,
  input: { key: string; charge: Charge; decision: Decision | null },
  ctx: MockContext,
): PaymentResult | null {
  const { method } = shapes;
  const { charge } = input;
  const session = shapes.session(input.key);
  const paid = () =>
    succeeded({
      operation: "authorize",
      method,
      status: "captured",
      providerReference: session,
      ...charge,
      processedAt: ctx.now(),
      providerResponse: shapes.paid(session, charge, ctx.now()),
    });
  if (plan === "success") return paid();
  if (isDecline(plan) && input.decision === "approve") {
    const code = forcedDeclineCode(plan, "insufficient_funds");
    return declined("authorize", code, "The wallet declined the payment.", session, shapes.rejected(session, code));
  }
  if (plan === "error") {
    const { code, message } = shapes.retryableError;
    return failed("authorize", code, message, true, { code, message });
  }
  if (plan === "fatal") {
    const { code, message } = shapes.fatalError;
    return failed("authorize", code, message, false, { code, message });
  }
  if (input.decision === "approve") return paid();
  if (input.decision === "cancel") {
    return declined(
      "authorize",
      "wallet_cancelled",
      "The guest cancelled at the wallet.",
      session,
      shapes.closed(session),
    );
  }
  const action = pageAction(shapes.actionType, { method, session, charge, key: input.key });
  if (!action) return null;
  const link = action.type === "redirect" ? action.url : action.data;
  return actionRequired(action, session, shapes.opened(session, charge, link, ctx.now()));
}
