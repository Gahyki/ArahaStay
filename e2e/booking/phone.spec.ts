import { holdAnyRoom } from "../support/api";
import { watchForErrors } from "../support/errors";
import { expectLeftOf, NARROW_PHONE } from "../support/layout";
import { text } from "../support/messages";
import { LOCALES } from "../support/plan";
import { expect, test } from "../support/test";
import { chooseMethod, expectConfirmation, fillGuest, lane, runIndex } from "./helpers";

for (const locale of LOCALES) {
  test(`${locale}: the phone bottom bar keeps the total and Pay within thumb reach`, async ({
    page,
    isMobile,
  }, testInfo) => {
    test.skip(!isMobile, "phones only");
    const errors = await watchForErrors(page);
    const holdId = await holdAnyRoom(
      page.request,
      lane("phoneBar", runIndex(locale, testInfo)),
      runIndex(locale, testInfo),
      locale,
    );
    await page.goto(`/${locale}/book/${holdId}`);

    const bar = page.locator('[data-bottom-bar="page"]');
    await expect(bar).toBeVisible();
    await expect(page.locator('[data-bottom-bar="default"]')).toBeHidden();
    const total = (await page.getByTestId("review-total").innerText()).split("\n")[0] ?? "";
    await expect(bar.getByTestId("bar-total")).toContainText(total);
    const payButton = bar.locator('button[type="submit"]');
    // The bar's Pay goes on to the wallet, or pays by card in place.
    await chooseMethod(page, "alipay");
    await expect(payButton).toHaveText(text(locale, "booking", "payment.continue"));
    await chooseMethod(page, "card");
    await expect(payButton).toHaveText(text(locale, "booking", "payment.pay"));
    // The in-page Pay button is for larger screens.
    await expect(page.locator('[data-testid="pay-step"] button[type="submit"]')).toBeHidden();
    // On the narrowest phone the total still ends before Pay, the language switcher down to its globe.
    const phone = page.viewportSize();
    if (!phone) throw new Error("no viewport");
    await page.setViewportSize({ ...NARROW_PHONE });
    await expectLeftOf(bar.getByTestId("bar-total").locator("[data-price-amount]"), payButton);
    await page.setViewportSize(phone);

    // Pay with nothing filled in, from the top of the page as a guest arrives: the first field and its error come
    // into view above the bar, not behind it.
    await page.evaluate(() => window.scrollTo(0, 0));
    await payButton.tap();
    const focused = page.locator('input[aria-invalid="true"]:focus');
    await expect(focused).toHaveCount(1);
    const fieldId = await focused.getAttribute("id");
    const barTop = (await bar.boundingBox())?.y ?? 0;
    for (const shown of [focused, page.locator(`#${fieldId}-error`)]) {
      await expect.poll(async () => (await shown.boundingBox())?.y ?? Number.POSITIVE_INFINITY).toBeLessThan(barTop);
      const box = await shown.boundingBox();
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(barTop);
    }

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
