import type { IsoDate } from "@gahyki/thehotel";
import { addDays, todayInZone } from "@gahyki/thehotel/dates";
import { SITE_TIME_ZONE } from "../../src/i18n/hotel";
import { holdRoom, placeBooking } from "../support/api";
import { bookingOf } from "../support/db";
import { yen } from "../support/plan";
import { adminBaseURL } from "../support/servers";
import { expect, test } from "../support/test";

// The building's policy: 100% from the 14th day before check-in, free before it, by the calendar in Japan (UTC+9, no
// daylight saving): free until 00:00 JST that day, 351 hours before the 15:00 check-in, whatever zone the staff's
// browser is in.
test.use({ baseURL: adminBaseURL, timezoneId: "America/Los_Angeles" });

const HOUR = 3_600_000;
const checkInAt = (date: IsoDate) => Date.parse(`${date}T15:00:00+09:00`);
const FREE_UNTIL = 14 * 24 + 15;
const chargeAt = (hours: number) => (hours >= FREE_UNTIL ? 0 : 10_000);

test("staff cancel at the fee the window in Japan time gives, 13 to 15 days out", async ({ page, request }) => {
  test.setTimeout(60_000);
  const today = todayInZone(new Date(), SITE_TIME_ZONE);
  // Today in Tokyo is the 14th day before a check-in 14 days out: 100% all day. 15 days out is free all day.
  for (const days of [13, 14, 15]) {
    const checkIn = addDays(today, days);
    const hours = (checkInAt(checkIn) - Date.now()) / HOUR;
    // A few minutes from a window's edge, the test could cross it: that day is left out.
    if (Math.abs(hours - FREE_UNTIL) < 0.1) continue;
    const stay = { checkIn, checkOut: addDays(checkIn, 1) };
    // One of the two Large Family Suites each, so the two projects never meet; the seed books neither on these days.
    const { holdId, total } = await holdRoom(request, { stay, code: "large-family-suite" });
    const booked = await placeBooking(request, { holdId, locale: "zh-TW", method: "card" });
    if (booked.outcome !== "confirmed") throw new Error(`booking ${days} days out: ${booked.outcome}`);
    const { id } = booked.booking;
    // The fee is a share of what was paid: wait for the card's capture.
    await expect.poll(async () => (await bookingOf(id)).payment.paidAmount).toBe(total);

    const bp = chargeAt(hours);
    expect(bp, `${days} days out`).toBe(days <= 14 ? 10_000 : 0);
    const fee = Math.floor((total * bp) / 10_000);
    const before = (checkInAt(checkIn) - Date.now()) / HOUR;
    await page.goto(`/en/admin/bookings/${id}/cancel`);
    const after = (checkInAt(checkIn) - Date.now()) / HOUR;
    const preview = page.locator("section").filter({ hasText: "If you cancel now" });
    const row = (label: string) => preview.locator("dl > div").filter({ has: page.locator("dt", { hasText: label }) });
    const timing = (await row("Now").innerText()).match(/(\d+) hours? before check-in \(JST\)/);
    expect(Number(timing?.[1])).toBeGreaterThanOrEqual(Math.floor(after));
    expect(Number(timing?.[1])).toBeLessThanOrEqual(Math.floor(before));
    await expect(row("Cancellation policy")).toContainText(
      bp === 0 ? "Free cancellation" : `The policy charges ${bp / 100}% of the total`,
    );
    await expect(row("Cancellation fee")).toContainText(yen(fee, "en"));
    await expect(row("Refund to the guest")).toContainText(yen(total - fee, "en"));

    await page.getByRole("button", { name: "Cancel this booking" }).click();
    await expect(page).toHaveURL(new RegExp(`/en/admin/bookings/${id}\\?done=cancelled`));
    const cancelled = await bookingOf(id);
    expect([cancelled.status, cancelled.cancellation?.fee], `${days} days out, ${hours.toFixed(1)} h`).toEqual([
      "cancelled",
      fee,
    ]);
  }
});
