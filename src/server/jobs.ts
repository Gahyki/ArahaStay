import { isHotelError } from "@gahyki/thehotel";
import { resolvePendingPayments } from "@gahyki/thehotel/booking";
import { sweepExpiredHolds } from "@gahyki/thehotel/inventory";
import { deliverPendingMessages } from "@gahyki/thehotel/outbox";
import { mailTransport, renderBookingEmail } from "@/email";
import { paymentsFor } from "@/payments";
import { hotel } from "./hotel";

const payments = () => ({ ...hotel, payments: paymentsFor(null) });
const delivery = () => ({ ...hotel, render: renderBookingEmail, transport: mailTransport() });

// Settles payments first, so an email the settlement queued goes out in the same pass.
export async function settleBooking(bookingId: string): Promise<void> {
  await attempt("resolvePendingPayments", () => resolvePendingPayments(payments(), { bookingId }));
  await attempt("deliverPendingMessages", () => deliverPendingMessages(delivery(), { bookingId }));
}

// The scheduled fallback for everything after() missed. One job failing does not stop the others.
export async function runScheduledJobs() {
  return {
    holds: await attempt("sweepExpiredHolds", () => sweepExpiredHolds(hotel)),
    payments: await attempt("resolvePendingPayments", () => resolvePendingPayments(payments())),
    messages: await attempt("deliverPendingMessages", () => deliverPendingMessages(delivery())),
  };
}

async function attempt<T>(job: string, run: () => Promise<T>): Promise<T | { error: string }> {
  try {
    return await run();
  } catch (error) {
    // The code or error name only: messages can carry guest details.
    const code = isHotelError(error) ? error.code : error instanceof Error ? error.name : "unknown";
    console.error(`${job} failed: ${code}`);
    return { error: code };
  }
}
