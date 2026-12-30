import type { IsoDate } from "@gahyki/thehotel";
import { addDays, todayInHotelZone } from "@gahyki/thehotel/dates";
import { formatYen } from "../../src/lib/price";
import { holdRoom, placeBooking } from "../support/api";
import { bookingOf } from "../support/db";
import { SLUGS } from "../support/plan";
import { adminBaseURL } from "../support/servers";
import { expect, test } from "../support/test";

// Araha Beach: free until 48 hours before check-in, 50% until 24 hours before, then 100%. Check-in is 15:00 in
// Japan (UTC+9, no daylight saving), whatever zone the staff's browser is in.
test.use({ baseURL: adminBaseURL, timezoneId: "America/Los_Angeles" });

const HOUR = 3_600_000;
const checkInAt = (date: IsoDate) => Date.parse(`${date}T15:00:00+09:00`);
const chargeAt = (hours: number) => (hours >= 48 ? 0 : hours >= 24 ? 5000 : 10_000);

test("staff cancel at the fee the window in Japan time gives, one to three days out", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(60_000);
  const today = todayInHotelZone(new Date());
  for (const days of [1, 2, 3]) {
    const checkIn = addDays(today, days);
    const hours = (checkInAt(checkIn) - Date.now()) / HOUR;
    // A few minutes from a window's edge, the test could cross it: that day is left out.
    if ([24, 48].some((edge) => Math.abs(hours - edge) < 0.1)) continue;
    const stay = { checkIn, checkOut: addDays(checkIn, 1) };
    const offer = testInfo.project.name === "mobile" ? 2 : 1;
    const { holdId, totalYen } = await holdRoom(request, { slug: SLUGS.arahaBeach, stay, offer });
    const booked = await placeBooking(request, { holdId, locale: "zh-TW", method: "card" });
    if (booked.outcome !== "confirmed") throw new Error(`booking ${days} days out: ${booked.outcome}`);
    const { id } = booked.booking;
    // The fee is a share of what was paid: wait for the card's capture.
    await expect.poll(async () => (await bookingOf(id)).payment.paidYen).toBe(totalYen);

    const bp = chargeAt(hours);
    const feeYen = Math.floor((totalYen * bp) / 10_000);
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
    await expect(row("Cancellation fee")).toContainText(formatYen(feeYen, "en"));
    await expect(row("Refund to the guest")).toContainText(formatYen(totalYen - feeYen, "en"));

    await page.getByRole("button", { name: "Cancel this booking" }).click();
    await expect(page).toHaveURL(new RegExp(`/en/admin/bookings/${id}\\?done=cancelled`));
    const cancelled = await bookingOf(id);
    expect([cancelled.status, cancelled.cancellation?.feeYen], `${days} days out, ${hours.toFixed(1)} h`).toEqual([
      "cancelled",
      feeYen,
    ]);
  }
});
