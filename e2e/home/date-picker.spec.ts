import { formatHotelDate, type IsoDate } from "@gahyki/thehotel/client";
import { addDays } from "@gahyki/thehotel/dates";
import type { Page } from "@playwright/test";
import { pickDay, showMonth } from "../search/support";
import { text } from "../support/messages";
import { BUILDING, LOCALES, plan } from "../support/plan";
import { expect, test } from "../support/test";
import { serveTiles } from "../support/tiles";

const calendarOf = (page: Page) => page.locator("#hero-search-dates-calendar");

for (const locale of LOCALES) {
  test.describe(locale, () => {
    test.beforeEach(async ({ page }) => {
      await serveTiles(page);
      await page.goto(`/${locale}`);
      await page.locator("#hero-search-dates").click();
      await expect(calendarOf(page)).toBeVisible();
    });

    test("29 February is selectable, the February before has none, and the stay opens the rooms for those dates", async ({
      page,
    }) => {
      const leap = plan.leapDay;
      test.skip(!leap, "needs a leap day in the horizon");
      const year = Number(leap?.slice(0, 4));
      const calendar = calendarOf(page);
      // The common year before, while its February can still be shown (the calendar starts at this month).
      const before = `${year - 1}-02`;
      if (before >= plan.today.slice(0, 7)) {
        await showMonth(calendar, locale, before);
        const february = calendar.locator(`table[data-month="${before}"]`);
        await expect(february.locator("[data-date]")).toHaveCount(28);
        await expect(calendar.locator(`[data-date="${before}-29"]`)).toHaveCount(0);
        await expect(february.locator("[data-date]").last()).toHaveAttribute("data-date", `${before}-28`);
      }

      await showMonth(calendar, locale, `${year}-02`);
      const leapDay = calendar.locator(`[data-date="${leap}"]`);
      await expect(calendar.locator(`table[data-month="${year}-02"] [data-date]`)).toHaveCount(29);
      await expect(leapDay).toBeEnabled();
      await leapDay.click();
      await expect(leapDay).toHaveAttribute("aria-pressed", "true");
      const checkOut = addDays(leap as IsoDate, 1);
      await pickDay(calendar, locale, checkOut);
      await expect(calendar).toBeHidden();

      const trigger = page.locator("#hero-search-dates");
      await expect(trigger).toContainText(formatHotelDate(leap as IsoDate, locale));
      await expect(trigger).toContainText(formatHotelDate(checkOut, locale));
      await page.getByRole("button", { name: text(locale, "home", "hero.checkAvailability"), exact: true }).click();
      await expect(page).toHaveURL(
        `/${locale}/stays/${BUILDING}?checkIn=${leap}&checkOut=${checkOut}&guests=2&rooms=1#rooms`,
      );
      await expect(page.locator("[data-rate-plan]").first()).toBeVisible();
    });
  });
}

// The device is in Honolulu with its clock three days behind, so its "today" is never Tokyo's.
test.describe("today comes from the server, not the device", () => {
  test.use({ timezoneId: "Pacific/Honolulu" });

  for (const locale of LOCALES) {
    test(`${locale}: today in Tokyo is marked and is the first open day`, async ({ page }) => {
      const behind = new Date(Date.now() - 3 * 86_400_000);
      const deviceToday = new Intl.DateTimeFormat("sv-SE", { timeZone: "Pacific/Honolulu" }).format(behind);
      expect(deviceToday).not.toBe(plan.today);
      await page.clock.setSystemTime(behind);
      await serveTiles(page);
      await page.goto(`/${locale}`);
      await page.locator("#hero-search-dates").click();
      const calendar = calendarOf(page);
      await expect(calendar.locator('[aria-current="date"]')).toHaveAttribute("data-date", plan.today);
      const firstOpen = calendar.locator(
        `table[data-month="${plan.today.slice(0, 7)}"] [data-date]:not([aria-disabled])`,
      );
      await expect(firstOpen.first()).toHaveAttribute("data-date", plan.today);
      await expect(calendar.locator(`[data-date="${deviceToday}"]:not([aria-disabled])`)).toHaveCount(0);
    });
  }
});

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

test("PageDown and PageUp move a month, to the last day of a shorter month", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard");
  const year = plan.leapDay?.slice(0, 4);
  test.skip(!year || `${year}-01-31` < plan.today, "needs 31 January before a leap day in the horizon");
  await serveTiles(page);
  // The check-in in the URL is where the calendar opens and focuses.
  await page.goto(`/en?checkIn=${year}-01-31&checkOut=${year}-02-01`);
  await page.locator("#hero-search-dates").click();
  const calendar = calendarOf(page);
  await expect(calendar.locator(`[data-date="${year}-01-31"]`)).toBeFocused();
  await page.keyboard.press("PageDown");
  await expect(calendar.locator(`[data-date="${year}-02-29"]`)).toBeFocused();
  await page.keyboard.press("PageDown");
  await expect(calendar.locator(`[data-date="${year}-03-29"]`)).toBeFocused();
  await page.keyboard.press("PageUp");
  await expect(calendar.locator(`[data-date="${year}-02-29"]`)).toBeFocused();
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
