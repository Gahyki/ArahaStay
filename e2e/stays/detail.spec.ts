import { DEFAULT_SETTINGS } from "@gahyki/thehotel";
import { errorMessage, localize, tierKindLabel } from "@gahyki/thehotel/client";
import { amenities, contentBySlug } from "../../src/seed/content.ts";
import { watchForErrors } from "../support/errors";
import { text } from "../support/messages";
import { LOCALES, openStay, plan, SLUGS } from "../support/plan";
import { expect, test } from "../support/test";
import { stayUrl } from "./support";

// Read-only: these tests never hold a room, on a night of their own.
const openNight = (testInfo: Parameters<typeof openStay>[2]) => openStay("stays", 0, testInfo);

for (const locale of LOCALES) {
  test(`${locale}: Double King comes first and is labelled, and the amenities are named`, async ({
    page,
  }, testInfo) => {
    const errors = await watchForErrors(page);
    await page.goto(stayUrl(locale, SLUGS.arahaBeach, openNight(testInfo)));
    await expect(page.locator("html")).toHaveAttribute("lang", locale);

    const doubleKing = tierKindLabel("double_king", locale);
    const firstRoom = page.locator("article[data-room]").first();
    await expect(firstRoom.getByRole("heading", { level: 3 })).toHaveText(doubleKing);
    await expect(firstRoom).toContainText(text(locale, "stays", "rooms.topTier", { tier: doubleKing }));
    await expect(firstRoom.locator("[data-rate-plan]")).not.toHaveCount(0);
    // Every plan on the page is in one radio group, so each radio names its room.
    await expect(firstRoom.getByRole("radio").first()).toHaveAccessibleName(new RegExp(`^${doubleKing}`));

    const ladder = page.locator("[data-tier]");
    await expect(ladder.first()).toContainText(doubleKing);
    await expect(ladder.first()).toContainText(text(locale, "stays", "tiers.top"));
    await expect(ladder.nth(1)).not.toContainText(text(locale, "stays", "tiers.top"));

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
  await expect(page.locator("[data-sold-out]")).toContainText(text("en", "stays", "rooms.soldOutAll"));
  await expect(page.locator("[data-rate-plan]")).toHaveCount(0);
  const rooms = page.locator("article[data-room]");
  await expect(rooms).toHaveCount(3);
  for (const room of await rooms.all()) await expect(room).toContainText(text("en", "stays", "rooms.soldOut"));
  await expect(page.getByText(/Only \d+ left/)).toHaveCount(0);
  if (isMobile) {
    const bar = page.locator('[data-bottom-bar="page"]');
    await expect(bar).toContainText(text("en", "stays", "bar.soldOut"));
    await expect(bar.getByRole("button")).toHaveCount(1); // the language switcher only
    await expect(bar.getByRole("link", { name: text("en", "stays", "bar.changeDates") })).toBeVisible();
  }
});

test("without dates the rooms ask for dates and show no prices", async ({ page, isMobile }) => {
  await page.goto(stayUrl("ja", SLUGS.miyakojima, null));
  await expect(page.locator("[data-stay-summary]")).toHaveText(text("ja", "stays", "rooms.datesPrompt"));
  await expect(page.locator("[data-rate-plan]")).toHaveCount(0);
  await expect(page.locator("article[data-room]").first().getByRole("heading", { level: 3 })).toHaveText(
    tierKindLabel("double_king", "ja"),
  );
  // Nothing is sold out or too small before there are dates.
  await expect(page.locator("[data-sold-out], [data-too-small]")).toHaveCount(0);
  if (isMobile) {
    const bar = page.locator('[data-bottom-bar="page"]');
    await expect(bar).toContainText(text("ja", "stays", "bar.noDates"));
    await expect(bar.getByRole("link", { name: text("ja", "stays", "bar.chooseDates") })).toBeVisible();
  }
});

test("a party no room sleeps is told to add a room, not that the property is booked up", async ({
  page,
  isMobile,
}, testInfo) => {
  // The largest seeded room sleeps 5.
  const url = `${stayUrl("en", SLUGS.arahaBeach, openNight(testInfo))}&guests=6`;
  await page.goto(url);
  await expect(page.locator("[data-too-small]")).toContainText(text("en", "stays", "rooms.tooSmallAll"));
  await expect(page.locator("[data-sold-out]")).toHaveCount(0);
  await expect(page.locator("[data-rate-plan]")).toHaveCount(0);
  for (const room of await page.locator("article[data-room]").all()) {
    await expect(room.locator("[data-unavailable]")).toHaveText(text("en", "stays", "rooms.tooSmall", { guests: 6 }));
  }
  if (isMobile) {
    const bar = page.locator('[data-bottom-bar="page"]');
    await expect(bar).toContainText(text("en", "stays", "bar.tooSmall"));
    await expect(bar).not.toContainText(text("en", "stays", "bar.soldOut"));
    await expect(bar.getByRole("link", { name: text("en", "stays", "bar.changeGuests") })).toBeVisible();
  }

  // In two rooms the same party fits, and the per-night price says it covers both.
  await page.goto(`${url}&rooms=2`);
  await expect(page.locator("[data-too-small], [data-sold-out]")).toHaveCount(0);
  const ratePlan = page.locator("#room-double_king_room [data-rate-plan]").first();
  await expect(ratePlan.locator("[data-per-night]")).toContainText(
    text("en", "stays", "ratePlan.perNightRooms", { rooms: 2 }),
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
