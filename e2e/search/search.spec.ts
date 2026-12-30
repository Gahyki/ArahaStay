import type { Stay } from "@gahyki/thehotel";
import { errorMessage } from "@gahyki/thehotel/client";
import { formatYen } from "../../src/lib/price.ts";
import { watchForErrors } from "../support/errors";
import { text } from "../support/messages";
import { BUILDING, LOCALES, openStay, roomCard, tierIdOf, tierName } from "../support/plan";
import { expect, test } from "../support/test";
import { serveTiles } from "../support/tiles";
import { apiDetail, query } from "./support";

// One building: its page is the search. /search sends the stay there, its form changes the stay and filters by the
// building's own room classes, and errors in the URL show there. The results list is e2e/multi's.

const roomsAt = (locale: string, stay: Stay | null, extra = "") =>
  `/${locale}/stays/${BUILDING}?${stay ? query(stay, extra) : extra.replace(/^&/, "")}`;

for (const locale of LOCALES) {
  test.describe(locale, () => {
    test("/search opens the building's rooms with the stay; each plan shows its tax-inclusive total", async ({
      page,
      request,
    }, testInfo) => {
      const stay = openStay("search", 0, testInfo);
      const errors = await watchForErrors(page);
      await serveTiles(page);
      await page.goto(`/${locale}/search?${query(stay, "&guests=2&rooms=1&region=okinawa")}`);
      await expect(page).toHaveURL(`${roomsAt(locale, stay, "&guests=2&rooms=1")}#rooms`);
      await expect(page.getByRole("form", { name: text(locale, "search", "form.label") })).toBeVisible();
      await expect(page.getByLabel(text(locale, "search", "form.region"), { exact: true })).toHaveCount(0);

      const detail = await apiDetail(request, `${BUILDING}?${query(stay, "&adults=2&children=0&rooms=1")}`);
      expect(detail.offers?.length).toBeGreaterThan(0);
      const taxIncluded = text(locale, "common", "price.taxIncluded");
      for (const offer of detail.offers ?? []) {
        for (const plan of offer.ratePlans) {
          const shown = page.locator(`[data-rate-plan="${plan.ratePlanId}"] [data-total]`);
          await expect(shown).toHaveAttribute("data-total", String(plan.quote.totalYen));
          await expect(shown).toContainText(formatYen(plan.quote.totalYen, locale));
          await expect(shown).toContainText(taxIncluded);
        }
      }
      expect(formatYen(1000, locale)).toMatch(
        { en: /^¥/, ja: /^￥/, "zh-CN": /^JP¥/, "zh-TW": /^¥/, ko: /^JP¥/ }[locale],
      );
      await page.waitForLoadState("networkidle");
      expect(errors).toEqual([]);
    });

    test("29 February 2027 in /search's URL is refused on the building's page, in this language", async ({ page }) => {
      await page.goto(`/${locale}/search?checkIn=2027-02-29&checkOut=2027-03-02`);
      await expect(page).toHaveURL(`${roomsAt(locale, null, "checkIn=2027-02-29&checkOut=2027-03-02")}#rooms`);
      await expect(page.locator("[data-issues]")).toHaveText(errorMessage("DATE_INVALID", locale));
      await expect(page.locator("[data-rate-plan]")).toHaveCount(0);
    });

    test("reversed dates in the URL are refused on the building's page, in this language", async ({
      page,
    }, testInfo) => {
      const stay = openStay("search", 1, testInfo);
      await page.goto(`/${locale}/search?checkIn=${stay.checkOut}&checkOut=${stay.checkIn}`);
      await expect(page.locator("[data-issues]")).toHaveText(errorMessage("STAY_CHECKOUT_NOT_AFTER_CHECKIN", locale));
      await expect(page.locator("[data-rate-plan]")).toHaveCount(0);
    });
  });
}

test("without dates /search opens the building's rooms, which ask for dates", async ({ page }) => {
  await page.goto("/zh-TW/search");
  await expect(page).toHaveURL(`/zh-TW/stays/${BUILDING}#rooms`);
  await expect(page.locator("[data-stay-summary]")).toHaveText(text("zh-TW", "stays", "rooms.datesPrompt"));
});

test("the room class field offers the building's own tiers and shows that tier and better", async ({
  page,
}, testInfo) => {
  const stay = openStay("search", 2, testInfo);
  await page.goto(roomsAt("en", stay, "&guests=2&rooms=1"));
  const form = page.getByRole("form", { name: text("en", "search", "form.label") });
  const tier = form.getByLabel(text("en", "search", "form.tier"), { exact: true });
  // The bottom tier "or better" is every room, the same as Any room.
  await expect(tier.locator("option")).toHaveText([
    text("en", "search", "form.anyTier"),
    tierName("royal-family-suite", "en"),
    text("en", "search", "form.tierAtLeast", { tier: tierName("large-family-suite", "en") }),
  ]);
  await tier.selectOption(tierIdOf("large-family-suite"));
  await form.getByRole("button", { name: text("en", "search", "form.submit"), exact: true }).click();
  await expect(page).toHaveURL(roomsAt("en", stay, `&guests=2&rooms=1&tier=${tierIdOf("large-family-suite")}`));
  await expect(page.locator("article[data-room]")).toHaveCount(2);
  await expect(page.locator(roomCard("family-suite"))).toHaveCount(0);
  const note = page.locator("[data-tier-filter]");
  await expect(note).toContainText(
    text("en", "stays", "rooms.tierFilter", { tier: tierName("large-family-suite", "en") }),
  );
  // The ladder still names every tier; only the shown ones link to their rooms.
  await expect(page.locator('[data-tier="family-suite"] a')).toHaveCount(0);
  await expect(page.locator('[data-tier="large-family-suite"] a')).toHaveCount(1);

  await note.getByRole("link", { name: text("en", "stays", "rooms.showAll") }).click();
  await expect(page).toHaveURL(`${roomsAt("en", stay, "&guests=2&rooms=1")}#rooms`);
  await expect(page.locator("article[data-room]")).toHaveCount(3);
  await expect(page.locator("[data-tier-filter]")).toHaveCount(0);
});

test("another building's tier in the URL filters nothing here and passes on", async ({ page }, testInfo) => {
  const stay = openStay("search", 2, testInfo);
  const elsewhere = "0b5c6a1e-3f7d-4c2a-9e1b-2d4f6a8c0e12";
  await page.goto(roomsAt("en", stay, `&guests=2&rooms=1&tier=${elsewhere}`));
  await expect(page.locator("article[data-room]")).toHaveCount(3);
  await expect(page.locator("[data-tier-filter]")).toHaveCount(0);
});

test("changing the form searches again with the new URL", async ({ page }, testInfo) => {
  const stay = openStay("search", 3, testInfo);
  await page.goto(roomsAt("ko", stay, "&guests=2&rooms=1"));
  const form = page.getByRole("form", { name: text("ko", "search", "form.label") });
  await form.getByLabel(text("ko", "search", "form.guests"), { exact: true }).selectOption("4");
  await form
    .getByLabel(text("ko", "search", "form.tier"), { exact: true })
    .selectOption(tierIdOf("royal-family-suite"));
  await form.getByRole("button", { name: text("ko", "search", "form.submit"), exact: true }).click();
  await expect(page).toHaveURL(roomsAt("ko", stay, `&guests=4&rooms=1&tier=${tierIdOf("royal-family-suite")}`));
  await expect(page.locator("article[data-room]")).toHaveCount(1);
  await expect(form.getByLabel(text("ko", "search", "form.guests"), { exact: true })).toHaveValue("4");
});

test("fewer guests than rooms brings the rooms down and greys out the rest", async ({ page }) => {
  await page.goto("/en");
  const form = page.getByRole("form", { name: text("en", "search", "form.label") });
  const rooms = form.getByLabel(text("en", "search", "form.rooms"), { exact: true });
  await rooms.selectOption("2");
  await form.getByLabel(text("en", "search", "form.guests"), { exact: true }).selectOption("1");
  await expect(rooms).toHaveValue("1");
  await expect(rooms.locator("option:disabled")).toHaveText(["2", "3", "4"]);
});
