import type { PropertySummary, RoomOffer } from "@gahyki/thehotel/search";
import type { Locator } from "@playwright/test";
import { localize } from "../../src/i18n/hotel";
import { photos } from "../../src/lib/photos";
import { galleryOf, ownSlots, shown, shownAll, storedGallery } from "../photos/support";
import { apiAllReviews, apiDetail, apiProperties, apiSearch, query } from "../search/support";
import { LOCATION_AND_REVIEWS } from "../stays/support";
import { holdRoom, placeBooking } from "../support/api";
import { watchForErrors } from "../support/errors";
import { HOME_ORDER, homeSections } from "../support/home";
import { expectDisplayHeadings } from "../support/layout";
import { text } from "../support/messages";
import { BUILDING, LOCALES, type Locale, plan, tierIdOf, tierName, yen } from "../support/plan";
import { expect, test } from "../support/test";
import { serveTiles } from "../support/tiles";
import { SECOND, SECOND_RATINGS } from "./building";

// The multi-building project: its server's database has the demo seed and a made-up second building
// (e2e/multi/seed.ts), so the paths a one-building site leaves out switch on by themselves: the results list, the
// region filter, a rating across buildings. Only the Search again test holds rooms, at the second building on a
// night of its own; the others only read.

const lowest = (offers: RoomOffer[]) => Math.min(...offers.flatMap((o) => o.ratePlans.map((p) => p.quote.total)));
const stay = plan.open[0];

test("home: Check availability leads to the search", async ({ page }) => {
  if (!stay) throw new Error("no open stay");
  const errors = await watchForErrors(page);
  await serveTiles(page);
  await page.goto(`/en?${query(stay)}`);
  await page.getByRole("button", { name: text("en", "home", "hero.checkAvailability"), exact: true }).click();
  await expect(page).toHaveURL(`/en/search?${query(stay, "&guests=2&rooms=1")}`);
  await expect(page.locator("[data-result]")).toHaveCount(2);
  await page.waitForLoadState("networkidle");
  expect(errors).toEqual([]);
});

test("home: one card per building, the rating across both, a place list per building", async ({ page, request }) => {
  const { properties, rating } = await apiProperties(request);
  expect(properties.map((property) => property.slug)).toEqual([BUILDING, SECOND.slug]);
  const own = (await apiDetail(request, BUILDING)).rating;
  // Every review of both buildings counts, so the rating is not the first building's own.
  expect(rating?.count).toBe((own?.count ?? 0) + SECOND_RATINGS.length);
  expect(rating?.average).not.toBe(own?.average);

  await serveTiles(page);
  await page.goto("/en");
  const proof = page.locator("[data-social-proof]");
  await expect(proof.locator("[data-rating-kind]").first()).toContainText(rating?.average.toFixed(1) ?? "missing");
  await expect(proof).toContainText(text("en", "home", "socialProof.across", { count: 2 }));
  await expect(page.locator("[data-stay]")).toHaveCount(2);
  await expect(page.locator("[data-room-teaser]")).toHaveCount(0);
  // The same order as with one building: the buildings, then the reviews.
  expect(await homeSections(page)).toEqual(HOME_ORDER);

  const tabs = page.getByRole("tablist", { name: text("en", "home", "location.tabsLabel") }).getByRole("tab");
  await expect(tabs).toHaveText(properties.map((property) => localize(property.name, "en")));
  const before = await page.locator('[role="tabpanel"]:not([hidden]) [data-places]').innerText();
  await tabs.nth(1).click();
  await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
  const after = page.locator('[role="tabpanel"]:not([hidden]) [data-places]');
  await expect(after).toBeVisible();
  expect(await after.innerText()).not.toBe(before);
  await tabs.nth(1).press("ArrowLeft");
  await expect(tabs.nth(0)).toBeFocused();
});

test("a building's page shows neither its neighborhood nor reviews; the home page has every review, by building", async ({
  page,
  request,
}) => {
  const { properties } = await apiProperties(request);
  for (const property of properties) {
    await page.goto(`/en/stays/${property.slug}`);
    await expect(page.locator("article[data-room]")).not.toHaveCount(0);
    await page.waitForLoadState("networkidle");
    await expect(page.locator(LOCATION_AND_REVIEWS), property.slug).toHaveCount(0);
  }
  // Every building's reviews together, newest first (ties keep the buildings' order).
  const all = (await Promise.all(properties.map((property) => apiAllReviews(request, property.slug))))
    .flat()
    .sort((a, b) => Date.parse(String(b.publishedAt)) - Date.parse(String(a.publishedAt)));
  await page.goto("/en");
  const more = page.locator("[data-all-reviews]");
  await more.getByText(text("en", "home", "socialProof.allReviews"), { exact: true }).click();
  await expect(more.locator("[data-review-id]")).toHaveCount(all.length);
  expect(
    await more.locator("[data-review-id]").evaluateAll((shown) => shown.map((one) => one.dataset.reviewId)),
  ).toEqual(all.map((review) => review.id));
  for (const property of properties) {
    await expect(more.locator("figcaption").filter({ hasText: localize(property.name, "en") })).not.toHaveCount(0);
  }
});

test("/search stays the search: a result per building with its lowest tax-inclusive total", async ({
  page,
  request,
}) => {
  if (!stay) throw new Error("no open stay");
  const result = await apiSearch(request, stay, "&adults=2&rooms=1");
  expect(result.hits.map((hit) => hit.slug).sort()).toEqual([BUILDING, SECOND.slug].sort());
  await page.goto(`/en/search?${query(stay, "&guests=2&rooms=1")}`);
  await expect(page).toHaveURL(`/en/search?${query(stay, "&guests=2&rooms=1")}`);
  await expect(page.locator("[data-result]")).toHaveCount(2);
  await expect(page.getByRole("heading", { name: text("en", "search", "results.count", { count: 2 }) })).toBeVisible();
  await expectDisplayHeadings(page, "on the search");
  for (const hit of result.hits) {
    const card = page.locator(`[data-result="${hit.slug}"]`);
    await expect(card.getByRole("heading", { level: 3 })).toHaveText(localize(hit.name, "en"));
    await expect(card.locator("[data-total]")).toContainText(yen(lowest(hit.offers), "en"));
    // Each building's own tiers, its top tier first.
    const top = hit.offers.find((offer) => offer.tier.rank === 0);
    if (top) await expect(card.locator("[data-tier]").first()).toHaveAttribute("data-tier", top.tier.code);
  }
});

// As on a building's page: choosing a room shows no location and no reviews. A card's name may hold its area
// ("Miyakojima Test Building"), so only the rest of the card is read.
async function expectNoPlaceNorTagline(card: Locator, property: PropertySummary, locale: Locale) {
  const rest = (await card.innerText()).replace(localize(property.name, locale), "");
  for (const shown of [property.tagline, property.area.name, property.region.name]) {
    expect(rest, `${property.slug} in ${locale}`).not.toContain(localize(shown, locale));
  }
}

test("search results show rooms and prices only: no location, no reviews", async ({ page, request }) => {
  if (!stay) throw new Error("no open stay");
  const { properties } = await apiProperties(request);
  const araha = properties.find((property) => property.slug === BUILDING);
  if (!araha) throw new Error("no Araha Stay");
  for (const locale of LOCALES) {
    await page.goto(`/${locale}/search?${query(stay, "&guests=2&rooms=1")}`);
    for (const property of properties) {
      const card = page.locator(`[data-result="${property.slug}"]`);
      await expect(card.getByRole("heading", { level: 3 })).toHaveText(localize(property.name, locale));
      await expect(card.locator("[data-tier]")).not.toHaveCount(0);
      await expect(card.locator("[data-total] [data-price-amount]")).toBeVisible();
      await expectNoPlaceNorTagline(card, property, locale);
    }
    await expect(page.locator(LOCATION_AND_REVIEWS), locale).toHaveCount(0);

    // Without dates: each building's card. With nothing free there: the building listed apart.
    await page.goto(`/${locale}/search`);
    for (const property of properties) {
      const card = page.locator(`[data-stay="${property.slug}"]`);
      await expect(card.getByRole("heading", { level: 3 })).toHaveText(localize(property.name, locale));
      await expectNoPlaceNorTagline(card, property, locale);
    }
    await expect(page.locator(LOCATION_AND_REVIEWS), locale).toHaveCount(0);
    await page.goto(`/${locale}/search?${query(plan.soldOut.building, "&guests=2&rooms=1")}`);
    const apart = page.locator(`[data-unavailable="${BUILDING}"]`);
    await expect(apart).toContainText(localize(araha.name, locale));
    await expectNoPlaceNorTagline(apart, araha, locale);
    await expect(page.locator(LOCATION_AND_REVIEWS), locale).toHaveCount(0);
  }
});

test("each result and each card without dates opens its own building, with the stay", async ({ page, request }) => {
  if (!stay) throw new Error("no open stay");
  const asked = query(stay, "&guests=2&rooms=1");
  const hit = (await apiSearch(request, stay, "&adults=2&rooms=1")).hits.find((one) => one.slug === SECOND.slug);
  if (!hit) throw new Error("the second building has no offers");
  await page.goto(`/en/search?${asked}`);
  for (const slug of [BUILDING, SECOND.slug]) {
    await expect(page.locator(`[data-result="${slug}"]`).getByRole("link")).toHaveAttribute(
      "href",
      `/en/stays/${slug}?${asked}#rooms`,
    );
  }
  await page.locator(`[data-result="${SECOND.slug}"]`).getByRole("link").click();
  await expect(page).toHaveURL(`/en/stays/${SECOND.slug}?${asked}#rooms`);
  // Its own rooms, top tier first, at TheHotel's totals; the beds as given; its cleaning fee said in the total.
  const totals = hit.offers.flatMap((offer) => offer.ratePlans.map((plan) => String(plan.quote.total)));
  await expect(page.locator("[data-total]")).toHaveCount(totals.length);
  expect(await page.locator("[data-total]").evaluateAll((all) => all.map((one) => one.dataset.total))).toEqual(totals);
  const suite = page.locator("#room-ocean-suite_room");
  await expect(suite).toContainText(text("en", "stays", "rooms.beds.queen", { count: 2 }));
  await expect(suite).not.toContainText("double");
  await expect(suite.locator("[data-fees]").first()).toHaveText(
    text("en", "stays", "ratePlan.fees", { amount: yen(3_000, "en") }),
  );
  await page.goto(`/ja/stays/${SECOND.slug}?${asked}`);
  await expect(page.locator("#room-ocean-suite_room")).toContainText("フレキシブル");
  await expect(page.locator("#room-ocean-suite_room")).not.toContainText("Flexible");

  await page.goto("/en/search");
  for (const slug of [BUILDING, SECOND.slug]) {
    await expect(page.locator(`[data-stay="${slug}"]`).getByRole("link")).toHaveAttribute(
      "href",
      new RegExp(`^/en/stays/${slug}\\?`),
    );
  }
});

test("Search again on the booking pages leads to the search, with the stay", async ({ page }) => {
  const night = plan.open[1];
  if (!night) throw new Error("no open stay");
  const searchAgain = (scope: ReturnType<typeof page.getByTestId>) =>
    scope.getByRole("link", { name: text("en", "booking", "screens.searchAgain") });
  const href = `/en/search?${query(night, "&guests=2&rooms=1")}`;

  // A hold given back.
  const given = await holdRoom(page.request, { stay: night, slug: SECOND.slug });
  expect((await page.request.delete(`/api/hotel/holds/${given.holdId}?locale=en`)).ok()).toBe(true);
  await page.goto(`/en/book/${given.holdId}`);
  await expect(searchAgain(page.getByTestId("screen-expired"))).toHaveAttribute("href", href);

  // A booking whose payment failed for good: its confirmation page.
  const failed = await holdRoom(page.request, { stay: night, slug: SECOND.slug });
  const result = await placeBooking(page.request, {
    holdId: failed.holdId,
    locale: "en",
    method: "card",
    force: "fatal",
  });
  await page.goto(`/en/book/confirmation/${result.booking.id}`);
  await expect(searchAgain(page.getByTestId("confirmation-cancelled"))).toHaveAttribute("href", href);
});

test("the region filter lists both regions and keeps one building", async ({ page }) => {
  if (!stay) throw new Error("no open stay");
  await page.goto(`/en/search?${query(stay, "&guests=2&rooms=1")}`);
  const region = page.getByLabel(text("en", "search", "form.region"), { exact: true });
  await expect(region.locator("option")).toHaveText([
    text("en", "search", "form.anyRegion"),
    "Okinawa Island",
    "Miyako Islands",
  ]);
  await region.selectOption(SECOND.region);
  await page.getByRole("button", { name: text("en", "search", "form.submit"), exact: true }).click();
  await expect(page).toHaveURL(`/en/search?${query(stay, `&guests=2&rooms=1&region=${SECOND.region}`)}`);
  await expect(page.locator("[data-result]")).toHaveCount(1);
  await expect(page.locator(`[data-result="${SECOND.slug}"]`)).toBeVisible();
});

test("the minimum tier names the first building's ladder and matches the other by class", async ({ page }) => {
  if (!stay) throw new Error("no open stay");
  await page.goto(`/en/search?${query(stay, "&guests=2&rooms=1")}`);
  await expect(page.getByLabel(text("en", "search", "form.tier"), { exact: true }).locator("option")).toHaveText([
    text("en", "search", "form.anyTier"),
    tierName("royal-family-suite", "en"),
    text("en", "search", "form.tierAtLeast", { tier: tierName("large-family-suite", "en") }),
  ]);
  // Large Family Suite or better: those two at Araha Stay; at the other building, its suite-class tier only.
  await page.goto(`/en/search?${query(stay, `&guests=2&rooms=1&tier=${tierIdOf("large-family-suite")}`)}`);
  await expect(page.locator(`[data-result="${BUILDING}"]`)).toBeVisible();
  const codes = (slug: string) =>
    page
      .locator(`[data-result="${slug}"] [data-tier]`)
      .evaluateAll((rows) => rows.map((row) => row.getAttribute("data-tier")));
  expect(await codes(BUILDING)).toEqual(["royal-family-suite", "large-family-suite"]);
  expect(await codes(SECOND.slug)).toEqual(["ocean-suite"]);
});

test("a building with nothing free is listed apart; 'Only N left' where TheHotel says so", async ({
  page,
  request,
}) => {
  await page.goto(`/en/search?${query(plan.soldOut.building, "&guests=2&rooms=1")}`);
  await expect(page.getByRole("heading", { name: text("en", "search", "results.unavailableTitle") })).toBeVisible();
  await expect(page.locator(`[data-unavailable="${BUILDING}"]`)).toBeVisible();
  await expect(page.locator(`[data-result="${BUILDING}"]`)).toHaveCount(0);
  await expect(page.locator(`[data-result="${SECOND.slug}"]`)).toBeVisible();

  const result = await apiSearch(request, plan.oneLeft, "&adults=2&rooms=1");
  await page.goto(`/en/search?${query(plan.oneLeft, "&guests=2&rooms=1")}`);
  await expect(page.locator(`[data-result="${BUILDING}"] [data-tier="large-family-suite"]`)).toContainText(
    text("en", "search", "results.onlyLeft", { count: 1 }),
  );
  for (const hit of result.hits) {
    for (const offer of hit.offers) {
      const row = page.locator(`[data-result="${hit.slug}"] [data-tier="${offer.tier.code}"]`);
      if (offer.scarce) {
        await expect(row).toContainText(text("en", "search", "results.onlyLeft", { count: offer.availableRooms }));
      } else await expect(row).not.toContainText("Only");
    }
  }
});

test("search results and the home cards use each building's cover; the made-up one keeps its placeholders", async ({
  page,
  request,
}) => {
  if (!stay) throw new Error("no open stay");
  const cover = ownSlots?.gallery[0]?.src ?? photos.arahaBeach.src;
  const second = (await apiProperties(request)).properties.find((property) => property.slug === SECOND.slug);
  await page.goto(`/en/search?${query(stay)}`);
  expect(await shown(page.locator(`[data-result="${BUILDING}"] img`))).toBe(cover);
  expect(await shown(page.locator(`[data-result="${SECOND.slug}"] img`))).toBe(second?.photo?.src);
  await page.goto("/en");
  expect(await shown(page.locator(`[data-stay="${BUILDING}"] img`))).toBe(cover);
  expect(await shown(page.locator(`[data-stay="${SECOND.slug}"] img`))).toBe(second?.photo?.src);

  await page.goto(`/en/stays/${SECOND.slug}`);
  const { detail, images } = await galleryOf(page, request, SECOND.slug);
  expect(await shownAll(images)).toEqual(storedGallery(detail));
  await expect(page.locator("[data-place-photos]")).toHaveCount(0);
});
