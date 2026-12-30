import { type HotelDeps, isHotelError } from "@gahyki/thehotel";
import { releaseHold } from "@gahyki/thehotel/inventory";
import { isReplacedBy } from "./hold-reuse";
import { findBookingOfHold, findHold, findRoomTypeOfPlan } from "./load";

// Another tab may have just booked or given back the hold, or the sweep released it.
const GONE = new Set(["HOLD_NOT_FOUND", "HOLD_NOT_ACTIVE", "PAYMENT_IN_PROGRESS"]);

/**
 * Gives back, as Change room does, those of this browser's holds (`holdIds`) that a POST /holds with `body` replaces
 * (isReplacedBy) and that have no booking yet. True when it gave one back.
 */
export async function releaseReplacedHolds(
  deps: HotelDeps,
  holdIds: readonly string[],
  body: Readonly<Record<string, unknown>>,
): Promise<boolean> {
  const roomTypeId = await findRoomTypeOfPlan(deps, body.ratePlanId);
  if (!roomTypeId) return false;
  const now = deps.clock.now();
  let released = false;
  for (const holdId of holdIds) {
    const hold = await findHold(deps, holdId);
    if (!hold || !isReplacedBy(hold, roomTypeId, body, now) || (await findBookingOfHold(deps, holdId))) continue;
    try {
      await releaseHold(deps, holdId, "guest_abandoned");
      released = true;
    } catch (error) {
      if (!isHotelError(error) || !GONE.has(error.code)) throw error;
    }
  }
  return released;
}
