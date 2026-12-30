import { isHotelError } from "@gahyki/thehotel";
import { type ResolveOptions, resolvePendingPayments } from "@gahyki/thehotel/booking";
import { type SweepResult, sweepExpiredHolds } from "@gahyki/thehotel/inventory";
import { deliverPendingMessages } from "@gahyki/thehotel/outbox";
import { mailTransport, renderBookingEmail } from "@/email";
import { paymentsFor } from "@/payments";
import { hotel } from "./hotel";

const payments = () => ({ ...hotel, payments: paymentsFor(null) });
const delivery = () => ({ ...hotel, render: renderBookingEmail, transport: mailTransport() });

// The code or error name only: messages can carry guest details.
const codeOf = (error: unknown) => (isHotelError(error) ? error.code : error instanceof Error ? error.name : "unknown");

// An attempt whose adapter threw: the resolver goes on with the others and tries it again on a later run.
const reportUnsettled: NonNullable<ResolveOptions["onError"]> = (error, attempt) =>
  console.error(
    `payment not settled: ${attempt.operation} #${attempt.attemptNo} of booking ${attempt.bookingId} (${codeOf(error)})`,
  );

// Settles payments first, so an email the settlement queued goes out in the same pass.
export async function settleBooking(bookingId: string): Promise<void> {
  await attempt("resolvePendingPayments", () =>
    resolvePendingPayments(payments(), { bookingId, onError: reportUnsettled }),
  );
  await attempt("deliverPendingMessages", () => deliverPendingMessages(delivery(), { bookingId }));
}

// TheHotel's sweep tidies at most this many holds a call: a run calls again while one used them all.
export const SWEEP_LIMIT = 100;

export async function sweepAllExpiredHolds(): Promise<SweepResult> {
  let released = 0;
  for (;;) {
    const swept = (await sweepExpiredHolds(hotel, { limit: SWEEP_LIMIT })).released;
    released += swept;
    if (swept < SWEEP_LIMIT) return { released };
  }
}

// The scheduled fallback for everything after() missed. One job failing does not stop the others.
export async function runScheduledJobs() {
  return {
    holds: await attempt("sweepExpiredHolds", () => sweepAllExpiredHolds()),
    payments: await attempt("resolvePendingPayments", () =>
      resolvePendingPayments(payments(), { onError: reportUnsettled }),
    ),
    messages: await attempt("deliverPendingMessages", () => deliverPendingMessages(delivery())),
  };
}

async function attempt<T>(job: string, run: () => Promise<T>): Promise<T | { error: string }> {
  try {
    return await run();
  } catch (error) {
    const code = codeOf(error);
    console.error(`${job} failed: ${code}`);
    return { error: code };
  }
}
