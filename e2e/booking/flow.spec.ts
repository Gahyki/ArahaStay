import type { Stay } from "@gahyki/thehotel";
import { formatHotelDate } from "@gahyki/thehotel/client";
import { expect, test } from "@playwright/test";
import {
  bookingsOfHold,
  chooseMethod,
  expectConfirmation,
  fillGuest,
  guestName,
  holdRoom,
  LOCALES,
  lane,
  pay,
  plan,
  reportCsp,
  runIndex,
  text,
  watchErrors,
} from "./helpers";

test.beforeEach(async ({ page }) => reportCsp(page));

for (const locale of LOCALES) {
  test.describe(locale, () => {
    test("the three steps end on a confirmation in this language, which another browser cannot open", async ({
      page,
      browser,
    }, testInfo) => {
      const errors = watchErrors(page);
      const holdId = await holdRoom(page, lane("flow"), runIndex(locale, testInfo), locale);
      await page.goto(`/${locale}/book/${holdId}`);

      await expect(page.getByRole("navigation", { name: text(locale, "steps.label") })).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(text(locale, "page.title"));
      await expect(page.getByTestId("hold-countdown")).toBeVisible();
      await expect(page.getByTestId("policy-text")).toContainText("JST");
      const total = (await page.getByTestId("review-total").innerText()).split("\n")[0] ?? "";
      expect(total).toMatch(/\d,\d{3}/);

      await fillGuest(page, locale);
      await chooseMethod(page, "card");
      await pay(page, testInfo);
      const bookingId = await expectConfirmation(page, locale);
      await expect(
        page.getByText(text(locale, "confirmation.thanks").replace("{name}", guestName(locale))),
      ).toBeVisible();
      await expect(page.getByTestId("confirmation-total")).toContainText(total);
      await expect(page.getByTestId("confirmation-policy")).toHaveAttribute("lang", locale);

      const [booking] = await bookingsOfHold(holdId);
      expect(booking?.id).toBe(bookingId);
      expect(booking?.status).toBe("confirmed");
      expect(booking?.locale).toBe(locale);
      await expect(page.getByTestId("confirmation-policy")).toHaveText(booking?.policy.text ?? "");

      // Another browser has no hold cookie: it gets the "check your email" page, never the booking.
      const other = await browser.newContext();
      const stranger = await other.newPage();
      await stranger.goto(`/${locale}/book/confirmation/${bookingId}`);
      await expect(stranger.getByTestId("check-email")).toBeVisible();
      await expect(stranger.getByText(booking?.reference ?? "-")).toHaveCount(0);
      await other.close();
      expect(errors).toEqual([]);
    });

    test("same-day booking: tonight, from 15:00 JST", async ({ page }, testInfo) => {
      const errors = watchErrors(page);
      const tonight: Stay = plan.soldOut.americanVillage;
      expect(tonight.checkIn).toBe(plan.today);
      const holdId = await holdRoom(page, tonight, runIndex(locale, testInfo), locale);
      await page.goto(`/${locale}/book/${holdId}`);
      await expect(page.getByTestId("review-checkIn")).toContainText(formatHotelDate(plan.today, locale));
      await fillGuest(page, locale);
      await chooseMethod(page, "card");
      await pay(page, testInfo);
      await expectConfirmation(page, locale);
      await expect(page.getByTestId("confirmation")).toContainText(formatHotelDate(plan.today, locale));
      expect(errors).toEqual([]);
    });

    test("the leap stay, 27 February to 1 March 2028: three nights", async ({ page }, testInfo) => {
      const errors = watchErrors(page);
      expect(plan.leapStay).toEqual({ checkIn: "2028-02-27", checkOut: "2028-03-01" });
      const stay = plan.leapStay as Stay;
      const holdId = await holdRoom(page, stay, runIndex(locale, testInfo), locale);
      await page.goto(`/${locale}/book/${holdId}`);
      await expect(page.getByTestId("review-checkIn")).toContainText(formatHotelDate(stay.checkIn, locale));
      await expect(page.getByTestId("review-checkOut")).toContainText(formatHotelDate(stay.checkOut, locale));
      await fillGuest(page, locale);
      await chooseMethod(page, "card");
      await pay(page, testInfo);
      await expectConfirmation(page, locale);
      const [booking] = await bookingsOfHold(holdId);
      expect(booking?.nights).toBe(3);
      expect(booking?.quote.lines.filter((line) => line.kind === "room_night").map((line) => line.date)).toEqual([
        "2028-02-27",
        "2028-02-28",
        "2028-02-29",
      ]);
      expect(errors).toEqual([]);
    });
  });
}
