import { type HotelDeps, isHotelError } from "@gahyki/thehotel";
import { getBooking } from "@gahyki/thehotel/booking";
import { freeCancellationDeadline } from "@gahyki/thehotel/cancellation";
import type { OutboundMessageView } from "@gahyki/thehotel/outbox";
import { getPropertyDetail } from "@gahyki/thehotel/search";
import { freeCancellation } from "@/components/booking/cancellation";
import { formatPropertyAddress } from "@/lib/address";

/** What an email shows beyond TheHotel's payload, read from the booking and its building when it is sent. */
export interface EmailExtras {
  /** The address as the building's page gives it: as written where it is, then its Latin form. */
  address: string[];
  /** The free-cancellation deadline, when it had passed before the booking was confirmed. */
  freeEndedBeforeBooking: Date | null;
}

const GONE = new Set(["BOOKING_NOT_FOUND", "PROPERTY_NOT_FOUND"]);

/** Null for a message without a booking, or whose booking or building is gone (or no longer listed). */
export async function emailExtras(deps: HotelDeps, message: OutboundMessageView): Promise<EmailExtras | null> {
  if (!message.bookingId) return null;
  try {
    const booking = await getBooking(deps, message.bookingId);
    const { address } = await getPropertyDetail(deps, { id: booking.propertyId });
    // Confirmed by TheHotel's clock; createdAt is the database's.
    const bookedAt = booking.confirmedAt ?? booking.createdAt;
    const free = freeCancellation(freeCancellationDeadline(booking.policy.snapshot), bookedAt);
    const forms = [formatPropertyAddress(address, message.locale), address.forms?.en];
    return {
      address: [...new Set(forms.filter((form) => form !== undefined && form !== ""))] as string[],
      freeEndedBeforeBooking: free.kind === "ended" ? free.deadline : null,
    };
  } catch (error) {
    if (isHotelError(error) && GONE.has(error.code)) return null;
    throw error;
  }
}
