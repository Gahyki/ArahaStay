import { expect, test } from "@playwright/test";
import { fillGuest, holdRoom, LOCALES, lane, reportCsp, runIndex, text, watchErrors } from "./helpers";

test.beforeEach(async ({ page }) => reportCsp(page));

// The E2E server runs with one-minute holds (HOTEL_HOLD_MINUTES=1).
for (const locale of LOCALES) {
  test(`${locale}: a one-minute hold runs out on the page and stays expired on the server`, async ({
    page,
  }, testInfo) => {
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    const holdId = await holdRoom(page, lane("expiry"), runIndex(locale, testInfo), locale);
    await page.goto(`/${locale}/book/${holdId}`);
    await expect(page.getByTestId("hold-countdown")).toHaveText(/\b[01]:\d\d\b/);
    await fillGuest(page, locale);

    const expired = page.getByTestId("screen-expired");
    await expect(expired).toBeVisible({ timeout: 90_000 });
    await expect(expired).toContainText(text(locale, "screens.expired.title"));
    await expect(expired.getByRole("link", { name: text(locale, "screens.searchAgain") })).toHaveAttribute(
      "href",
      new RegExp(`/${locale}/search\\?checkIn=\\d{4}-\\d{2}-\\d{2}&checkOut=`),
    );

    await page.reload();
    await expect(page.getByTestId("screen-expired")).toBeVisible();
    await expect(page.locator("#guest-givenName")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}
