import type { HoldView } from "@gahyki/thehotel/inventory";

type Hold = Pick<HoldView, "status" | "expiresAt" | "ratePlanId" | "stay" | "occupancy">;

/** True when POST /holds with `body` asks for exactly this hold (TheHotel's defaults: no children, one room) and it is still on. */
export function isSameActiveHold(hold: Hold, body: Readonly<Record<string, unknown>>, now: Date): boolean {
  return (
    hold.status === "active" &&
    hold.expiresAt.getTime() > now.getTime() &&
    hold.ratePlanId === body.ratePlanId &&
    hold.stay.checkIn === body.checkIn &&
    hold.stay.checkOut === body.checkOut &&
    hold.occupancy.adults === body.adults &&
    hold.occupancy.children === (body.children ?? 0) &&
    hold.occupancy.rooms === (body.rooms ?? 1)
  );
}
