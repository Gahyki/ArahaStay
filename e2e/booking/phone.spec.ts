import { expect, test } from "@playwright/test";
import {
  chooseMethod,
  expectConfirmation,
  fillGuest,
  holdRoom,
  LOCALES,
  lane,
  reportCsp,
  runIndex,
  text,
  watchErrors,
} from "./helpers";

test.beforeEach(async ({ page }) => reportCsp(page));

for (const locale of LOCALES) {
  test(`${locale}: the phone bottom bar keeps the total and Pay within thumb reach`, async ({
    page,
    isMobile,
  }, testInfo) => {
    test.skip(!isMobile, "phones only");
    const errors = watchErrors(page);
    const holdId = await holdRoom(page, lane("phoneBar"), runIndex(locale, testInfo), locale);
    await page.goto(`/${locale}/book/${holdId}`);

    const bar = page.locator('[data-bottom-bar="page"]');
    await expect(bar).toBeVisible();
    await expect(page.locator('[data-bottom-bar="default"]')).toBeHidden();
    const total = (await page.getByTestId("review-total").innerText()).split("\n")[0] ?? "";
    await expect(bar.getByTestId("bar-total")).toContainText(total);
    const payButton = bar.locator('button[type="submit"]');
    // The bar's Pay goes on to the wallet, or pays by card in place.
    await chooseMethod(page, "alipay");
    await expect(payButton).toHaveText(text(locale, "payment.continue"));
    await chooseMethod(page, "card");
    await expect(payButton).toHaveText(text(locale, "payment.pay"));
    // The in-page Pay button is for larger screens.
    await expect(page.locator('[data-testid="pay-step"] button[type="submit"]')).toBeHidden();

    await fillGuest(page, locale);
    const viewport = page.viewportSize();
    const box = await payButton.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeGreaterThan((viewport?.height ?? 0) * 0.75);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(viewport?.height ?? 0);
    await payButton.tap();
    await expectConfirmation(page, locale);
    expect(errors).toEqual([]);
  });
}
