import { formatHotelDate, type IsoDate } from "@gahyki/thehotel/client";
import { addDays } from "@gahyki/thehotel/dates";
import { expect, type Page, test } from "@playwright/test";
import { locales, pickDay, plan, serveTiles, showMonth, text } from "../search/support";

const calendarOf = (page: Page) => page.locator("#hero-search-dates-calendar");

for (const locale of locales) {
  test.describe(locale, () => {
    test.beforeEach(async ({ page }) => {
      await serveTiles(page);
      await page.goto(`/${locale}`);
      await page.locator("#hero-search-dates").click();
      await expect(calendarOf(page)).toBeVisible();
    });

    test("2028-02-29 is selectable, 2027-02 has no 29th, and the stay searches with those dates", async ({ page }) => {
      const calendar = calendarOf(page);
      await showMonth(calendar, locale, "2027-02");
      const february2027 = calendar.locator('table[data-month="2027-02"]');
      await expect(february2027.locator("[data-date]")).toHaveCount(28);
      await expect(calendar.locator('[data-date="2027-02-29"]')).toHaveCount(0);
      await expect(february2027.locator("[data-date]").last()).toHaveAttribute("data-date", "2027-02-28");

      await showMonth(calendar, locale, "2028-02");
      const leapDay = calendar.locator('[data-date="2028-02-29"]');
      await expect(calendar.locator('table[data-month="2028-02"] [data-date]')).toHaveCount(29);
      await expect(leapDay).toBeEnabled();
      await leapDay.click();
      await expect(leapDay).toHaveAttribute("aria-pressed", "true");
      await pickDay(calendar, locale, "2028-03-01");
      await expect(calendar).toBeHidden();

      const trigger = page.locator("#hero-search-dates");
      await expect(trigger).toContainText(formatHotelDate("2028-02-29" as IsoDate, locale));
      await expect(trigger).toContainText(formatHotelDate("2028-03-01" as IsoDate, locale));
      await page.getByRole("button", { name: text(locale, "home", "hero.checkAvailability"), exact: true }).click();
      await expect(page).toHaveURL(`/${locale}/search?checkIn=2028-02-29&checkOut=2028-03-01&guests=2&rooms=1`);
      await expect(page.locator("[data-result]").first()).toBeVisible();
    });

    test("today comes from the server: earlier days are disabled, today is open", async ({ page }) => {
      const calendar = calendarOf(page);
      const today = calendar.locator(`[data-date="${plan.today}"]`);
      await expect(today).toHaveAttribute("aria-current", "date");
      await expect(today).toBeEnabled();
      const yesterday = calendar.locator(`[data-date="${addDays(plan.today, -1)}"]`);
      if ((await yesterday.count()) > 0) await expect(yesterday).toBeDisabled();
    });
  });
}

test("check-out must be after check-in and at most 30 nights later", async ({ page }) => {
  await serveTiles(page);
  await page.goto("/en");
  await page.locator("#hero-search-dates").click();
  const calendar = calendarOf(page);
  const checkIn = plan.open[0]?.checkIn ?? plan.today;
  await pickDay(calendar, "en", checkIn);
  await expect(calendar.locator(`[data-date="${checkIn}"]`)).toHaveAttribute("aria-pressed", "true");
  await expect(calendar).toBeVisible();
  await showMonth(calendar, "en", addDays(checkIn, 31).slice(0, 7));
  await expect(calendar.locator(`[data-date="${addDays(checkIn, 31)}"]`)).toBeDisabled();
  await expect(calendar.locator(`[data-date="${addDays(checkIn, 30)}"]`)).toBeEnabled();
  await calendar.locator(`[data-date="${addDays(checkIn, 31)}"]`).click({ force: true });
  await expect(calendar).toBeVisible();
  await calendar.locator(`[data-date="${addDays(checkIn, 30)}"]`).click();
  await expect(calendar).toBeHidden();
  await expect(page.locator("#hero-search-dates")).toContainText(formatHotelDate(addDays(checkIn, 30), "en"));
});

test("Check availability without dates opens the calendar and asks for check-in", async ({ page }) => {
  await serveTiles(page);
  await page.goto("/ja");
  await page.getByRole("button", { name: text("ja", "home", "hero.checkAvailability"), exact: true }).click();
  await expect(calendarOf(page)).toBeVisible();
  await expect(page).toHaveURL("/ja");
  await page.keyboard.press("Escape");
  await expect(page.locator("#hero-search").getByText(text("ja", "search", "errors.checkInMissing"))).toBeVisible();
  await expect(page.locator("#hero-search-dates")).toHaveAttribute("aria-invalid", "true");
});

test("arrow keys move between days and Enter picks one", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard");
  await serveTiles(page);
  await page.goto("/en");
  await page.locator("#hero-search-dates").click();
  const calendar = calendarOf(page);
  await expect(calendar.locator(`[data-date="${plan.today}"]`)).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(calendar.locator(`[data-date="${addDays(plan.today, 7)}"]`)).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(calendar.locator(`[data-date="${addDays(plan.today, 8)}"]`)).toHaveAttribute("aria-pressed", "true");
});
