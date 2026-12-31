import { type HotelDeps, isHotelError, type Stay } from "@gahyki/thehotel";
import { getAvailability, type HoldView, releaseHold } from "@gahyki/thehotel/inventory";
import { isReplacedBy } from "./hold-reuse";
import { findBookingOfHold, findHold, findRoomTypeOfPlan } from "./load";

// Another tab may have just booked or given back the hold, or the sweep released it.
const GONE = new Set(["HOLD_NOT_FOUND", "HOLD_NOT_ACTIVE", "PAYMENT_IN_PROGRESS"]);

/**
 * Gives back, as Change room does, those of this browser's holds (`holdIds`) that a POST /holds with `body` replaces
 * (isReplacedBy) and that have no booking yet, but only when TheHotel would then take the new hold: every night of
 * the stay has its rooms once theirs are back, and `clientKey` (the request's; null with the cap off) is under its
 * cap. True when it gave one back.
 */
export async function releaseReplacedHolds(
  deps: HotelDeps,
  holdIds: readonly string[],
  body: Readonly<Record<string, unknown>>,
  clientKey: string | null,
): Promise<boolean> {
  const roomTypeId = await findRoomTypeOfPlan(deps, body.ratePlanId);
  if (!roomTypeId) return false;
  const now = deps.clock.now();
  const replaced: HoldView[] = [];
  for (const holdId of holdIds) {
    const hold = await findHold(deps, holdId);
    if (!hold || !isReplacedBy(hold, roomTypeId, body, now) || (await findBookingOfHold(deps, holdId))) continue;
    replaced.push(hold);
  }
  if (replaced.length === 0) return false;
  if (!(await fitsWithout(deps, roomTypeId, body, replaced))) return false;
  if (!(await underCapWithout(deps, clientKey, replaced, now))) return false;
  let released = false;
  for (const hold of replaced) {
    try {
      await releaseHold(deps, hold.id, "guest_abandoned");
      released = true;
    } catch (error) {
      if (!isHotelError(error) || !GONE.has(error.code)) throw error;
    }
  }
  return released;
}

/** Every night of the body's stay has the rooms it asks for once `replaced` give theirs back. */
async function fitsWithout(
  deps: HotelDeps,
  roomTypeId: string,
  body: Readonly<Record<string, unknown>>,
  replaced: readonly HoldView[],
): Promise<boolean> {
  const rooms = body.rooms ?? 1;
  if (typeof rooms !== "number") return false;
  const stay = { checkIn: body.checkIn, checkOut: body.checkOut } as Stay;
  const [availability] = await getAvailability(deps, { roomTypeIds: [roomTypeId], stay });
  if (!availability || availability.nights.length === 0) return false;
  return availability.nights.every((night) => {
    const own = replaced
      .filter((hold) => hold.stay.checkIn <= night.date && night.date < hold.stay.checkOut)
      .reduce((sum, hold) => sum + hold.occupancy.rooms, 0);
    return !night.stopSell && night.total - night.inUse + own >= rooms;
  });
}

/** TheHotel's cap counts a client's active, unexpired holds: those left once `replaced` are given back. */
async function underCapWithout(
  deps: HotelDeps,
  clientKey: string | null,
  replaced: readonly HoldView[],
  now: Date,
): Promise<boolean> {
  if (clientKey === null) return true;
  const active = await deps.db.orm.public.Hold.where({ clientKey, status: "active" })
    .where((hold) => hold.expiresAt.gt(now))
    .select("id")
    .all();
  const ids = new Set(replaced.map((hold) => hold.id));
  return active.filter((row) => !ids.has(String(row.id))).length < deps.settings.maxActiveHoldsPerClient;
}
