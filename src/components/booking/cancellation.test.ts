import type { IsoDate } from "@gahyki/thehotel";
import { buildPolicySnapshot, evaluateCancellation, freeCancellationDeadline } from "@gahyki/thehotel/cancellation";
import { localToInstant } from "@gahyki/thehotel/dates";
import { describe, expect, it } from "vitest";
import { SITE_TIME_ZONE } from "@/i18n/hotel";
import { freeCancellation } from "./cancellation";

const checkIn = "2026-12-30" as IsoDate;
const policy = (rules: { hoursBeforeCheckIn: number; chargeBasisPoints: number }[], refundable = true) =>
  buildPolicySnapshot({
    checkIn,
    checkInTime: "15:00",
    timezone: SITE_TIME_ZONE,
    refundable,
    policyCode: "flexible",
    rules,
  });
// A stepped policy (not the building's own, which is 100% from 00:00 on the 14th day): free until 48 h before
// check-in, 50% until 24 h, then 100%.
const stepped = policy([
  { hoursBeforeCheckIn: 48, chargeBasisPoints: 0 },
  { hoursBeforeCheckIn: 24, chargeBasisPoints: 5000 },
]);
const free = (at: Date) => evaluateCancellation(stepped, { at, total: 30_000, paid: 30_000 }).freeCancellation;

describe("free cancellation on the review", () => {
  it("has ended for a same-day booking, as TheHotel charges it", () => {
    const now = localToInstant(checkIn, "09:00", SITE_TIME_ZONE);
    const deadline = freeCancellationDeadline(stepped);
    expect(deadline?.toISOString()).toBe("2026-12-28T06:00:00.000Z");
    expect(freeCancellation(deadline, now)).toEqual({ kind: "ended", deadline });
    expect(free(now)).toBe(false);
  });

  it("is open until the deadline itself, and ends the moment after", () => {
    const deadline = freeCancellationDeadline(stepped) as Date;
    const after = new Date(deadline.getTime() + 1);
    expect(freeCancellation(deadline, deadline)).toEqual({ kind: "until", deadline });
    expect(free(deadline)).toBe(true);
    expect(freeCancellation(deadline, after)).toEqual({ kind: "ended", deadline });
    expect(free(after)).toBe(false);
  });

  it("is none for a rate without a free window and for a non-refundable rate", () => {
    const now = localToInstant("2026-12-01" as IsoDate, "09:00", SITE_TIME_ZONE);
    const fee = policy([{ hoursBeforeCheckIn: 72, chargeBasisPoints: 3000 }]);
    expect(freeCancellation(freeCancellationDeadline(fee), now)).toEqual({ kind: "none" });
    expect(freeCancellation(freeCancellationDeadline(policy([], false)), now)).toEqual({ kind: "none" });
  });
});
