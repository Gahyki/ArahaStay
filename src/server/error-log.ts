import { isHotelError } from "@gahyki/thehotel";

const ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** The error's code or name only: messages can carry guest details. */
export function errorCodeOf(error: unknown): string {
  return isHotelError(error) ? error.code : error instanceof Error ? error.name : "unknown";
}

/**
 * TheHotel's onError, told every error it answers 500 INTERNAL for: the method, the route (ids as :id) and the
 * error's code or name, never a body, a guest or an id.
 */
export function logApiError(error: unknown, request: Request): void {
  const path = new URL(request.url).pathname.replace(ID, ":id");
  console.error(`booking API ${request.method} ${path} failed: ${errorCodeOf(error)}`);
}
