import type { HoldView } from "@gahyki/thehotel/inventory";

type Hold = Pick<
  HoldView,
  "status" | "expiresAt" | "roomTypeId" | "ratePlanId" | "stay" | "occupancy" | "priceChanged"
>;

const isActive = (hold: Hold, now: Date) => hold.status === "active" && hold.expiresAt.getTime() > now.getTime();

/**
 * True when POST /holds with `body` asks for exactly this hold (TheHotel's defaults: no children, one room) and it is
 * still on at its price. One whose price moved can never be booked: TheHotel makes a new one (or this one gives way).
 */
export function isSameActiveHold(hold: Hold, body: Readonly<Record<string, unknown>>, now: Date): boolean {
  return (
    isActive(hold, now) &&
    !hold.priceChanged &&
    hold.ratePlanId === body.ratePlanId &&
    hold.stay.checkIn === body.checkIn &&
    hold.stay.checkOut === body.checkOut &&
    hold.occupancy.adults === body.adults &&
    hold.occupancy.children === (body.children ?? 0) &&
    hold.occupancy.rooms === (body.rooms ?? 1)
  );
}

/**
 * True when a new hold of `roomTypeId` for the body's stay replaces this one: it is still on, of the same room type,
 * and shares a night with the stay (another plan, party or dates after Back from step 3).
 */
export function isReplacedBy(
  hold: Hold,
  roomTypeId: string,
  body: Readonly<Record<string, unknown>>,
  now: Date,
): boolean {
  const { checkIn, checkOut } = body;
  return (
    isActive(hold, now) &&
    hold.roomTypeId === roomTypeId &&
    typeof checkIn === "string" &&
    typeof checkOut === "string" &&
    hold.stay.checkIn < checkOut &&
    checkIn < hold.stay.checkOut
  );
}
