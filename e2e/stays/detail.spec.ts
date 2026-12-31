import { errorMessage, localize, SITE_TIME_ZONE } from "../../src/i18n/hotel";
import { wordPieces } from "../../src/i18n/word-breaks";
import { zonedTimeParts } from "../../src/lib/hotel-time";
import { amenities, contentBySlug } from "../../src/seed/content.ts";
import { SCARCITY_THRESHOLD } from "../../src/server/settings.ts";
import { watchForErrors } from "../support/errors";
import { expectWrapsBetweenParts, lineStarts } from "../support/layout";
import { text } from "../support/messages";
import { BUILDING, LOCALES, openStay, plan, roomCard, tierName, topTierName } from "../support/plan";
import { expect, test } from "../support/test";
import { LOCATION_AND_REVIEWS, stayUrl } from "./support";

// Read-only: these tests never hold a room, on a night of their own.
const openNight = (testInfo: Parameters<typeof openStay>[2]) => openStay("stays", 0, testInfo);

for (const locale of LOCALES) {
  test(`${locale}: the top tier comes first and is labelled, and the amenities are named`, async ({
    page,
  }, testInfo) => {
    const errors = await watchForErrors(page);
    await page.goto(stayUrl(locale, BUILDING, openNight(testInfo)));
    await expect(page.locator("html")).toHaveAttribute("lang", locale);

    const top = topTierName(locale);
    const firstRoom = page.locator("article[data-room]").first();
    await expect(firstRoom.getByRole("heading", { level: 3 })).toHaveText(top);
    await expect(firstRoom).toContainText(text(locale, "stays", "rooms.topTier", { tier: top }));
    await expect(firstRoom.locator("[data-rate-plan]")).not.toHaveCount(0);
    // Every plan on the page is in one radio group, so each radio names its room.
    await expect(firstRoom.getByRole("radio").first()).toHaveAccessibleName(new RegExp(`^${top}`));

    const ladder = page.locator("[data-tier]");
    await expect(ladder.first()).toContainText(top);
    await expect(ladder.first()).toContainText(text(locale, "stays", "tiers.top"));
    await expect(ladder.nth(1)).not.toContainText(text(locale, "stays", "tiers.top"));

    // In the amenities' own order, as TheHotel lists them.
    const expected = contentBySlug[BUILDING].amenityCodes
      .map((code) => {
        const amenity = amenities.find((entry) => entry.code === code);
        if (!amenity) throw new Error(`no amenity ${code}`);
        return amenity;
      })
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .map((amenity) => localize(amenity.name, locale));
    await expect(page.locator("#amenities li")).toHaveText(expected);

    // Check-in and check-out at the building, with its zone, and every price tax-inclusive.
    // The zone last, so a narrow column never leaves "から" alone on a line.
    await expect(page.locator("[data-check-in]")).toHaveText(
      text(locale, "stays", "facts.checkInFrom", zonedTimeParts("15:00", SITE_TIME_ZONE, locale)),
    );
    await expect(page.locator("[data-check-out]")).toHaveText(
      text(locale, "stays", "facts.checkOutBy", zonedTimeParts("11:00", SITE_TIME_ZONE, locale)),
    );
    expect(await page.locator("body").innerText()).not.toContain("\uFFFD");
    await page.waitForLoadState("networkidle");
    expect(errors).toEqual([]);
  });
}

// Where every search lands with one building. The neighborhood and the reviews are on the home page only.
test("choosing a room: the steps, Search again, the rooms and the bar, with no location and no reviews", async ({
  page,
  isMobile,
}, testInfo) => {
  for (const locale of LOCALES) {
    await page.goto(stayUrl(locale, BUILDING, openNight(testInfo)));
    const main = page.locator("main");
    const steps = main.getByRole("navigation", { name: text(locale, "booking", "steps.label") });
    await expect(steps.locator('[aria-current="step"]')).toContainText(text(locale, "booking", "steps.room"));
    await expect(main.getByRole("form", { name: text(locale, "search", "form.label") })).toBeVisible();
    await expect(main.locator("article[data-room]")).toHaveCount(3);
    const bar = page.locator('[data-bottom-bar="page"]');
    await expect(bar).toBeAttached();
    if (isMobile) await expect(bar).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(page.locator(LOCATION_AND_REVIEWS), locale).toHaveCount(0);
    await expect(main.getByRole("heading", { name: text(locale, "home", "location.title") })).toHaveCount(0);
  }
});

test("a seeded night with one Large Family Suite left shows 'Only 1 left' there, and only where it is true", async ({
  page,
  request,
}) => {
  const query = new URLSearchParams({ ...plan.oneLeft, adults: "2", children: "0", rooms: "1" });
  const api = await request.get(`/api/hotel/properties/${BUILDING}?${query}`);
  const offers = (await api.json()).data.offers as { code: string; availableRooms: number; scarce: boolean }[];
  await page.goto(stayUrl("en", BUILDING, plan.oneLeft));
  const large = page.locator(roomCard("large-family-suite"));
  await expect(large.getByRole("heading", { level: 3 })).toHaveText(tierName("large-family-suite", "en"));
  await expect(large).toContainText("Only 1 left");
  // The one-unit listings are free that night: no unit of theirs was taken, so no label.
  for (const code of ["royal-family-suite", "family-suite"] as const) {
    expect(offers.find((offer) => offer.code === code)).toMatchObject({ availableRooms: 1, scarce: false });
    await expect(page.locator(roomCard(code))).not.toContainText(/Only \d+ left/);
  }
  for (const offer of offers) {
    const card = page.locator(roomCard(offer.code as Parameters<typeof roomCard>[0]));
    if (offer.scarce) await expect(card).toContainText(`Only ${offer.availableRooms} left`);
    else await expect(card).not.toContainText(/Only \d+ left/);
  }
  // Never above the site's threshold, on any room.
  for (const shown of await page.getByText(/^Only \d+ left$/).allTextContents()) {
    expect(Number(shown.replace(/\D/g, ""))).toBeLessThanOrEqual(SCARCITY_THRESHOLD);
  }
});

test("a night the building is fully booked shows no offers", async ({ page, isMobile }) => {
  await page.goto(stayUrl("en", BUILDING, plan.soldOut.building));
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

test("29 February with the top tier booked: the other suites are on sale, the top one is sold out", async ({
  page,
}) => {
  const stay = plan.soldOut.topTier;
  test.skip(!stay, "needs 29 February inside the horizon");
  if (!stay) return;
  await page.goto(stayUrl("en", BUILDING, stay));
  await expect(page.locator(roomCard("royal-family-suite")).locator("[data-unavailable]")).toHaveText(
    text("en", "stays", "rooms.soldOut"),
  );
  await expect(page.locator(roomCard("large-family-suite")).locator("[data-rate-plan]")).not.toHaveCount(0);
  await expect(page.locator(roomCard("family-suite")).locator("[data-rate-plan]")).not.toHaveCount(0);
});

test("without dates the rooms ask for dates and show no prices", async ({ page, isMobile }) => {
  await page.goto(stayUrl("ja", BUILDING, null));
  await expect(page.locator("[data-stay-summary]")).toHaveText(text("ja", "stays", "rooms.datesPrompt"));
  await expect(page.locator("[data-rate-plan]")).toHaveCount(0);
  await expect(page.locator("article[data-room]").first().getByRole("heading", { level: 3 })).toHaveText(
    topTierName("ja"),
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
  // The largest unit, the Royal Family Suite, sleeps 15.
  const url = `${stayUrl("en", BUILDING, openNight(testInfo))}&guests=16`;
  await page.goto(url);
  await expect(page.locator("[data-too-small]")).toContainText(text("en", "stays", "rooms.tooSmallAll"));
  await expect(page.locator("[data-sold-out]")).toHaveCount(0);
  await expect(page.locator("[data-rate-plan]")).toHaveCount(0);
  for (const room of await page.locator("article[data-room]").all()) {
    await expect(room.locator("[data-unavailable]")).toHaveText(text("en", "stays", "rooms.tooSmall", { guests: 16 }));
  }
  if (isMobile) {
    const bar = page.locator('[data-bottom-bar="page"]');
    await expect(bar).toContainText(text("en", "stays", "bar.tooSmall"));
    await expect(bar).not.toContainText(text("en", "stays", "bar.soldOut"));
    await expect(bar.getByRole("link", { name: text("en", "stays", "bar.changeGuests") })).toBeVisible();
  }

  // In two rooms the same party fits the two Large Family Suites, and the per-night price says it covers both. The
  // other suites have one unit each, which is not sold out; one of them does not sleep 16, so nothing is offered.
  await page.goto(`${url}&rooms=2`);
  await expect(page.locator("[data-too-small], [data-sold-out], [data-fewer]")).toHaveCount(0);
  const royal = page.locator(roomCard("royal-family-suite"));
  await expect(royal.locator("[data-unavailable]")).toHaveText(text("en", "stays", "rooms.onlyUnits", { count: 1 }));
  await expect(royal.locator("[data-fewer-rooms]")).toHaveCount(0);
  const ratePlan = page.locator(`${roomCard("large-family-suite")} [data-rate-plan]`).first();
  await expect(ratePlan.locator("[data-per-night]")).toContainText(
    text("en", "stays", "ratePlan.perNightRooms", { rooms: 2 }),
  );
});

test("a party only rooms already taken would sleep is told to try other dates, not that no room sleeps it", async ({
  page,
  isMobile,
}) => {
  // 16 guests in two rooms fit the two Large Family Suites, and one of them is booked on the one-left night.
  await page.goto(`${stayUrl("en", BUILDING, plan.oneLeft)}&guests=16&rooms=2`);
  await expect(page.locator("[data-sold-out]")).toContainText(text("en", "stays", "rooms.soldOutAll"));
  await expect(page.locator("[data-too-small], [data-fewer], [data-rate-plan]")).toHaveCount(0);
  await expect(page.locator(`${roomCard("large-family-suite")} [data-unavailable]`)).toHaveText(
    text("en", "stays", "rooms.onlyFree", { count: 1 }),
  );
  if (isMobile) {
    const bar = page.locator('[data-bottom-bar="page"]');
    await expect(bar).toContainText(text("en", "stays", "bar.soldOut"));
    await expect(bar.getByRole("link", { name: text("en", "stays", "bar.changeDates") })).toBeVisible();
  }
});

test("more rooms than any suite has is not 'fully booked': each says how many it has and offers that many", async ({
  page,
  isMobile,
}, testInfo) => {
  await page.goto(`${stayUrl("ja", BUILDING, openNight(testInfo))}&guests=6&rooms=3`);
  await expect(page.locator("[data-fewer]")).toContainText(text("ja", "stays", "rooms.fewerAll"));
  await expect(page.locator("[data-sold-out], [data-too-small], [data-rate-plan]")).toHaveCount(0);
  const large = page.locator(roomCard("large-family-suite"));
  await expect(large.locator("[data-unavailable]")).toHaveText(text("ja", "stays", "rooms.onlyUnits", { count: 2 }));
  await expect(large.locator("[data-fewer-rooms]")).toHaveText(text("ja", "stays", "rooms.fewerRooms", { count: 2 }));
  if (isMobile) {
    const bar = page.locator('[data-bottom-bar="page"]');
    await expect(bar).toContainText(text("ja", "stays", "bar.fewer"));
    await expect(bar.getByRole("link", { name: text("ja", "stays", "bar.changeRooms") })).toBeVisible();
  }

  const royal = page.locator(roomCard("royal-family-suite"));
  await royal.locator("[data-fewer-rooms]").click();
  await expect(page).toHaveURL(/[?&]rooms=1(&|#|$)/);
  await expect(page).toHaveURL(/[?&]guests=6(&|#|$)/);
  await expect(royal.locator("[data-rate-plan]")).not.toHaveCount(0);
  await expect(page.locator("[data-fewer]")).toHaveCount(0);
});

test("on phones the bar says there are too many rooms as briefly as it says the other states", async ({
  page,
  isMobile,
}, testInfo) => {
  test.skip(!isMobile, "phones only");
  for (const locale of LOCALES) {
    await page.goto(`${stayUrl(locale, BUILDING, openNight(testInfo))}&guests=6&rooms=3`);
    const status = page
      .locator('[data-bottom-bar="page"]')
      .getByText(text(locale, "stays", "bar.fewer"), { exact: true });
    // Two lines at most in English, as "No room fits" takes; one in Japanese, Chinese and Korean.
    for (const width of [320, 360, 412]) {
      await page.setViewportSize({ width, height: 800 });
      expect((await lineStarts(status)).length, `${locale} at ${width} px`).toBeLessThanOrEqual(
        locale === "en" ? 1 : 0,
      );
    }
  }
});

test("on phones a Japanese room or tier name wraps only between its words", async ({ page, isMobile }, testInfo) => {
  test.skip(!isMobile, "phones only");
  await page.goto(stayUrl("ja", BUILDING, openNight(testInfo)));
  const names = page.locator("article[data-room] h3, [data-tier] .phrase");
  await expect(names).toHaveCount(6);
  for (const width of [320, 344, 360, 375]) {
    await page.setViewportSize({ width, height: 800 });
    for (const name of await names.all()) {
      const shown = (await name.textContent()) ?? "";
      const ends = new Set(wordPieces(shown, "ja").map((_, index, pieces) => pieces.slice(0, index).join("").length));
      const starts = await lineStarts(name);
      const lines = [0, ...starts].map((start, index) => shown.slice(start, [...starts, shown.length][index]));
      expect(
        starts.every((start) => ends.has(start)),
        `${lines.join(" / ")} at ${width} px`,
      ).toBe(true);
    }
  }
});

test("on phones the stay and each room's beds wrap between their parts, never inside a count", async ({
  page,
  isMobile,
}, testInfo) => {
  test.skip(!isMobile, "phones only");
  for (const locale of LOCALES) {
    await page.goto(stayUrl(locale, BUILDING, openNight(testInfo)));
    const stay = page.locator("[data-stay-summary] > span");
    const beds = page.locator("article[data-room] li:has([data-part])");
    await expect(beds).toHaveCount(3);
    for (const width of [320, 344, 360, 375, 390, 414]) {
      await page.setViewportSize({ width, height: 800 });
      await expectWrapsBetweenParts(stay, `${locale} at ${width} px`, true);
      for (const line of await beds.all()) await expectWrapsBetweenParts(line, `${locale} at ${width} px`);
    }
  }
});

test("29 February 2027 in the URL is refused on the page, in the guest's language", async ({ page }) => {
  await page.goto(`/ko/stays/${BUILDING}?checkIn=2027-02-29&checkOut=2027-03-01`);
  await expect(page.locator("[data-issues]")).toHaveText(errorMessage("DATE_INVALID", "ko"));
  await expect(page.locator("[data-rate-plan]")).toHaveCount(0);
});

test("an unknown property gets the not-found page", async ({ page }) => {
  const response = await page.goto("/en/stays/no-such-place");
  expect(response?.status()).toBe(404);
});
