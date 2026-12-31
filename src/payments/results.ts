import type {
  DeclineCode,
  PaymentAction,
  PaymentActionRequired,
  PaymentDeclined,
  PaymentFailed,
  PaymentMethod,
  PaymentOperation,
  PaymentSucceeded,
  PaymentTimedOut,
} from "@gahyki/thehotel/payments";

type Response = Readonly<Record<string, unknown>>;

/** A cancel moves no money, and TheHotel's cancel request names no currency: ISO 4217's code for "no currency". */
export const NO_CURRENCY = "XXX";

export function succeeded(input: {
  operation: PaymentOperation;
  method: PaymentMethod;
  status: PaymentSucceeded["status"];
  providerReference: string;
  amount: number;
  currency: string;
  processedAt: Date;
  providerResponse: Response;
}): PaymentSucceeded {
  return { outcome: "success", ...input };
}

export function declined(
  operation: PaymentOperation,
  declineCode: DeclineCode,
  message: string,
  providerReference: string | null,
  providerResponse: Response,
): PaymentDeclined {
  return { outcome: "declined", operation, declineCode, message, providerReference, providerResponse };
}

export function failed(
  operation: PaymentOperation,
  errorCode: string,
  message: string,
  retryable: boolean,
  providerResponse: Response,
): PaymentFailed {
  return { outcome: "error", operation, errorCode, message, retryable, providerResponse };
}

export function actionRequired(
  action: PaymentAction,
  providerReference: string,
  providerResponse: Response,
): PaymentActionRequired {
  return { outcome: "action_required", operation: "authorize", action, providerReference, providerResponse };
}

export function timedOut(operation: PaymentOperation, elapsedMs: number): PaymentTimedOut {
  return { outcome: "timeout", operation, elapsedMs };
}
