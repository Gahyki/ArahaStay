/** The booking API's routes the site reads or rewrites answers of, in front of TheHotel. */
export type BookingRoute = "holds" | "bookings" | "payment" | "other";

/**
 * Which of them a request is, by TheHotel's spelling rules: no empty segment, fixed segments as written, the id
 * segment anything TheHotel would decode. So every request TheHotel routes to POST /bookings/:id/payment is "payment"
 * here too, also with a percent-encoded id.
 */
export function bookingRouteOf(method: string, pathname: string, base: string): BookingRoute {
  if (method !== "POST" || !pathname.startsWith(`${base}/`)) return "other";
  const segments = pathname.slice(base.length + 1).split("/");
  if (segments.includes("")) return "other";
  const [first, id, last, ...rest] = segments;
  if (first === "holds" && id === undefined) return "holds";
  if (first !== "bookings") return "other";
  if (id === undefined) return "bookings";
  return last === "payment" && rest.length === 0 && decodes(id) ? "payment" : "other";
}

function decodes(segment: string): boolean {
  try {
    decodeURIComponent(segment);
    return true;
  } catch {
    return false;
  }
}
