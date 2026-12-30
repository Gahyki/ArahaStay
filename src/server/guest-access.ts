import type { GuestAccess } from "@gahyki/thehotel/http";

/**
 * TheHotel's guestAccess: the holds in this browser's signed cookie (`holdIds`) and the bookings made from them. A
 * wallet's return may bring the guest back in another browser (a QR code scanned on a phone); it starts no attempt and
 * only the provider can make one that ends the open attempt, so it is let in from anywhere, and the route leaves the
 * guest's names, the reference, the hold's id and the provider's page out there.
 */
export async function allowsGuest(
  access: GuestAccess,
  holdIds: readonly string[],
  holdOfBooking: (bookingId: string) => Promise<string | null>,
): Promise<boolean> {
  if (access.purpose === "return") return true;
  if (holdIds.length === 0) return false;
  if (access.kind === "hold") return holdIds.includes(access.id);
  const holdId = await holdOfBooking(access.id);
  return holdId !== null && holdIds.includes(holdId);
}
