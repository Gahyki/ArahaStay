import { holdAnyRoom } from "../support/api";
import { bookingsOfHold, cancelBookingsOf, succeeded } from "../support/db";
import { watchForErrors } from "../support/errors";
import { text } from "../support/messages";
import { BUILDING, LOCALES } from "../support/plan";
import { expect, test } from "../support/test";
import { chooseMethod, expectConfirmation, fillGuest, lane, pay, runIndex } from "./helpers";

// The E2E server runs with one-minute holds (HOTEL_HOLD_MINUTES=1).
for (const locale of LOCALES) {
  test(`${locale}: a one-minute hold runs out on the page and stays expired on the server`, async ({
    page,
  }, testInfo) => {
    test.setTimeout(150_000);
    const errors = await watchForErrors(page);
    const holdId = await holdAnyRoom(
      page.request,
      lane("expiry", runIndex(locale, testInfo)),
      runIndex(locale, testInfo),
      locale,
    );
    await page.goto(`/${locale}/book/${holdId}`);
    await expect(page.getByTestId("hold-countdown")).toHaveText(/\b[01]:\d\d\b/);
    await fillGuest(page, locale);

    const expired = page.getByTestId("screen-expired");
    await expect(expired).toBeVisible({ timeout: 90_000 });
    await expect(expired).toContainText(text(locale, "booking", "screens.expired.title"));
    await expect(expired.getByRole("link", { name: text(locale, "booking", "screens.searchAgain") })).toHaveAttribute(
      "href",
      new RegExp(`/${locale}/stays/${BUILDING}\\?checkIn=\\d{4}-\\d{2}-\\d{2}&checkOut=.*#rooms$`),
    );

    await page.reload();
    await expect(page.getByTestId("screen-expired")).toBeVisible();
    await expect(page.locator("#guest-givenName")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test("en: a payment whose answer was lost is not called expired when the countdown ends", async ({
  page,
}, testInfo) => {
  test.setTimeout(150_000);
  const errors = await watchForErrors(page, { allowNetworkErrors: true });
  const holdId = await holdAnyRoom(
    page.request,
    lane("expiry", runIndex("en", testInfo)),
    runIndex("en", testInfo),
    "en",
  );
  try {
    await page.goto(`/en/book/${holdId}`);
    // The server books and charges (and extends the hold for the payment), but the answer never arrives.
    await page.route(
      (url) => url.pathname === "/api/hotel/bookings",
      async (route) => {
        await route.fetch();
        await route.abort("connectionreset");
      },
      { times: 1 },
    );
    await fillGuest(page, "en");
    await chooseMethod(page, "card");
    await pay(page, testInfo);
    const network = page.getByTestId("screen-network");
    await expect(network).toBeVisible();

    // The page's countdown runs out on the hold it knew; the booking may have gone through, so Check again stays.
    await expect(page.getByText(text("en", "booking", "countdown.ended"))).toBeVisible({ timeout: 90_000 });
    await expect(network).toBeVisible();
    await expect(page.getByTestId("screen-expired")).toHaveCount(0);
    await network.getByRole("button", { name: text("en", "booking", "screens.checkAgain") }).click();
    await expectConfirmation(page, "en");

    const bookings = await bookingsOfHold(holdId);
    expect(bookings).toHaveLength(1);
    expect(bookings[0] && succeeded(bookings[0], "authorize")).toBe(1);
    expect(errors).toEqual([]);
  } finally {
    await cancelBookingsOf(holdId);
  }
});
