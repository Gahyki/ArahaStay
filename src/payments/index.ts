import type { PaymentOperation, PaymentPort, PaymentResult } from "@gahyki/thehotel/payments";

// Fail-closed until the mock adapters land: every call is a non-retryable error, no payment is ever recorded.
// This folder imports only @gahyki/thehotel/payments, React and Next (never "@/"), so it can become its own library.
export function paymentsFor(_request: Request | null): PaymentPort {
  return unavailable;
}

function refused(operation: PaymentOperation): Promise<PaymentResult> {
  return Promise.resolve({
    outcome: "error",
    operation,
    errorCode: "payments_unavailable",
    message: "Payments are not set up",
    retryable: false,
    providerResponse: {},
  });
}

const unavailable: PaymentPort = {
  authorize: () => refused("authorize"),
  capture: () => refused("capture"),
  cancelAuthorization: () => refused("cancel_authorization"),
  refund: () => refused("refund"),
  retrieve: () => Promise.resolve(null),
};
