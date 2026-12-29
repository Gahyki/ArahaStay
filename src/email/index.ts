import type { MailTransport, RenderMessage } from "@gahyki/thehotel/outbox";

// Fail-closed until the email section lands: rendering and sending both fail, so no message is marked sent.
export const renderBookingEmail: RenderMessage = () => {
  throw new Error("Booking emails are not set up");
};

export function mailTransport(): MailTransport {
  return {
    send: () => Promise.reject(new Error("No mail transport is set up")),
  };
}
