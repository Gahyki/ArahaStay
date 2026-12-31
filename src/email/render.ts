import type { HotelDeps } from "@gahyki/thehotel";
import type { MessageKind, OutboundMessageView, OutgoingEmail, RenderMessage } from "@gahyki/thehotel/outbox";
import type { Locale } from "@/i18n/routing";
import { type EmailExtras, emailExtras } from "./extras";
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
export function renderBookingEmail(
  message: OutboundMessageView,
  extras: EmailExtras | null = null,
): BookingEmailMessage {
  const view = emailView(message, extras);
  return {
    to: message.toEmail,
    subject: view.subject,
    text: bookingEmailText(view),
    html: `<!DOCTYPE html>${renderHtml(BookingEmail({ view }))}`,
    meta: { kind: message.kind, locale: view.locale, reference: view.reference, bookingId: message.bookingId },
  };
}

/** deliverPendingMessages' renderer: each email with its booking's extras (emailExtras). */
export function bookingEmailRenderer(deps: HotelDeps): RenderMessage {
  return async (message) => renderBookingEmail(message, await emailExtras(deps, message));
}
