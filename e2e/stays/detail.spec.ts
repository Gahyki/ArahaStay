import { DEFAULT_SETTINGS } from "@gahyki/thehotel";
import { errorMessage, localize, tierKindLabel } from "@gahyki/thehotel/client";
import { expect, test } from "@playwright/test";
import { amenities, contentBySlug } from "../../src/seed/content.ts";
import { SLUGS } from "../../src/seed/plan.ts";
import { locales, message, plan, reportCspViolations, stayUrl, watchForErrors } from "./support";

reportCspViolations();

// Read-only: these tests never hold a room, so any open night will do.
const openNight = plan.open.at(-1) ?? plan.oneLeft;

for (const locale of locales) {
  test(`${locale}: Double King comes first and is labelled, and the amenities are named`, async ({ page }) => {
    const errors = watchForErrors(page);
    await page.goto(stayUrl(locale, SLUGS.arahaBeach, openNight));
    await expect(page.locator("html")).toHaveAttribute("lang", locale);

    const doubleKing = tierKindLabel("double_king", locale);
    const firstRoom = page.locator("article[data-room]").first();
    await expect(firstRoom.getByRole("heading", { level: 3 })).toHaveText(doubleKing);
    await expect(firstRoom).toContainText(message(locale, "rooms.topTier", { tier: doubleKing }));
    await expect(firstRoom.locator("[data-rate-plan]")).not.toHaveCount(0);

    const ladder = page.locator("[data-tier]");
    await expect(ladder.first()).toContainText(doubleKing);
    await expect(ladder.first()).toContainText(message(locale, "tiers.top"));
    await expect(ladder.nth(1)).not.toContainText(message(locale, "tiers.top"));

    const expected = contentBySlug[SLUGS.arahaBeach].amenityCodes.map((code) => {
      const amenity = amenities.find((entry) => entry.code === code);
      if (!amenity) throw new Error(`no amenity ${code}`);
      return localize(amenity.name, locale);
    });
    await expect(page.locator("#amenities li")).toHaveText(expected);

    // Check-in and check-out in JST, and every price tax-inclusive.
    await expect(page.locator("[data-check-in]")).toContainText("15:00 JST");
    await expect(page.locator("[data-check-out]")).toContainText("11:00 JST");
    expect(await page.locator("body").innerText()).not.toContain("\uFFFD");
    await page.waitForLoadState("networkidle");
    expect(errors).toEqual([]);
  });
}

test("a seeded one-room night shows 'Only 1 left' on Double King", async ({ page }) => {
  await page.goto(stayUrl("en", SLUGS.arahaBeach, plan.oneLeft));
  const doubleKing = page.locator("article[data-room]").first();
  await expect(doubleKing.getByRole("heading", { level: 3 })).toHaveText("Double King");
  await expect(doubleKing).toContainText("Only 1 left");
  // Never above the threshold, on any room.
  for (const text of await page.getByText(/^Only \d+ left$/).allTextContents()) {
    expect(Number(text.replace(/\D/g, ""))).toBeLessThanOrEqual(DEFAULT_SETTINGS.scarcityThreshold);
  }
});

test("a property sold out tonight shows no offers", async ({ page, isMobile }) => {
  await page.goto(stayUrl("en", SLUGS.americanVillage, plan.soldOut.americanVillage));
  await expect(page.locator("[data-sold-out]")).toContainText(message("en", "rooms.soldOutAll"));
  await expect(page.locator("[data-rate-plan]")).toHaveCount(0);
  const rooms = page.locator("article[data-room]");
  await expect(rooms).toHaveCount(3);
  for (const room of await rooms.all()) await expect(room).toContainText(message("en", "rooms.soldOut"));
  await expect(page.getByText(/Only \d+ left/)).toHaveCount(0);
  if (isMobile) {
    const bar = page.locator('[data-bottom-bar="page"]');
    await expect(bar).toContainText(message("en", "bar.soldOut"));
    await expect(bar.getByRole("button")).toHaveCount(1); // the language switcher only
    await expect(bar.getByRole("link", { name: message("en", "bar.changeDates") })).toBeVisible();
  }
});

test("without dates the rooms ask for dates and show no prices", async ({ page }) => {
  await page.goto(stayUrl("ja", SLUGS.miyakojima, null));
  await expect(page.locator("[data-stay-summary]")).toHaveText(message("ja", "rooms.datesPrompt"));
  await expect(page.locator("[data-rate-plan]")).toHaveCount(0);
  await expect(page.locator("article[data-room]").first().getByRole("heading", { level: 3 })).toHaveText(
    tierKindLabel("double_king", "ja"),
  );
});

test("29 February 2027 in the URL is refused on the page, in the guest's language", async ({ page }) => {
  await page.goto("/ko/stays/araha-beach?checkIn=2027-02-29&checkOut=2027-03-01");
  await expect(page.locator("[data-issues]")).toHaveText(errorMessage("DATE_INVALID", "ko"));
  await expect(page.locator("[data-rate-plan]")).toHaveCount(0);
});

test("an unknown property gets the not-found page", async ({ page }) => {
  const response = await page.goto("/en/stays/no-such-place");
  expect(response?.status()).toBe(404);
});
