import type { Locale } from "@gahyki/thehotel/client";
import type { MessageKind, OutgoingEmail, RenderMessage } from "@gahyki/thehotel/outbox";
import { renderHtml } from "./html";
import { BookingEmail, bookingEmailText } from "./template";
import { emailView } from "./view";

/** Travels with the email to the transport, which may log it: no address, name or body. */
export interface BookingEmailMeta {
  kind: MessageKind;
  locale: Locale;
  reference: string;
  bookingId: string | null;
}

export type BookingEmailMessage = OutgoingEmail & { meta: BookingEmailMeta };

/** A confirmation or cancellation email in the booking's language: subject, plain text and HTML. */
export const renderBookingEmail: RenderMessage = (message): BookingEmailMessage => {
  const view = emailView(message);
  return {
    to: message.toEmail,
    subject: view.subject,
    text: bookingEmailText(view),
    html: `<!DOCTYPE html>${renderHtml(BookingEmail({ view }))}`,
    meta: { kind: message.kind, locale: view.locale, reference: view.reference, bookingId: message.bookingId },
  };
};
