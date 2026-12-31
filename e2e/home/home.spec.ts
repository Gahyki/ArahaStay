import { formatDate } from "@gahyki/thehotel/client";
import type { Locator, Page } from "@playwright/test";
import { localize } from "../../src/i18n/hotel";
import { apiAllReviews, apiDetail, apiProperties, apiReviews } from "../search/support";
import { watchForErrors } from "../support/errors";
import { HOME_ORDER, homeSections } from "../support/home";
import { expectWrapsBetweenParts } from "../support/layout";
import { text } from "../support/messages";
import { BUILDING, LOCALES, plan, topTierName } from "../support/plan";
import { expect, test } from "../support/test";
import { blockTiles, isTileError, serveTiles } from "../support/tiles";

async function foldOf(page: Page, isMobile: boolean): Promise<number> {
  const viewport = page.viewportSize();
  if (!viewport) throw new Error("no viewport");
  if (!isMobile) return viewport.height;
  // The phone bottom bar covers the bottom of the screen.
  const bar = await page.locator('[data-bottom-bar="default"]').boundingBox();
  return bar?.y ?? viewport.height;
}

async function expectUncovered(control: Locator) {
  const covered = await control.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return !(hit && (hit === element || element.contains(hit)));
  });
  expect(covered).toBe(false);
}

for (const locale of LOCALES) {
  test.describe(locale, () => {
    test("the hero's steps, date picker and CTA are above the fold, with no CSP violation", async ({
      page,
      isMobile,
    }) => {
      const errors = await watchForErrors(page);
      await serveTiles(page);
      await page.goto(`/${locale}`);
      const dates = page.locator("#hero-search-dates");
      const cta = page.getByRole("button", { name: text(locale, "home", "hero.checkAvailability"), exact: true });
      const fold = await foldOf(page, isMobile);
      for (const control of [dates, cta]) {
        await expect(control).toBeVisible();
        const box = await control.boundingBox();
        expect(box?.y).toBeGreaterThanOrEqual(0);
        expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(fold);
        expect(box?.height).toBeGreaterThanOrEqual(44);
        await expectUncovered(control);
      }
      await expect(dates).toContainText(text(locale, "search", "form.checkIn"));
      // Step 1 of 3, and no region field: there is one building.
      const steps = page.locator("#search").getByRole("navigation", { name: text(locale, "booking", "steps.label") });
      await expect(steps.locator('[aria-current="step"]')).toContainText(text(locale, "booking", "steps.dates"));
      await expect(steps.locator("li")).toHaveCount(3);
      await expect(page.locator("#hero-search-region, #hero-search-tier")).toHaveCount(0);
      await page.waitForLoadState("networkidle");
      expect(errors).toEqual([]);
    });

    test("on short phones Check availability sits wholly above the bottom bar, with dates chosen too", async ({
      page,
      isMobile,
    }) => {
      test.skip(!isMobile, "phones only");
      const cta = page.getByRole("button", { name: text(locale, "home", "hero.checkAvailability"), exact: true });
      const bar = page.locator('[data-bottom-bar="default"]');
      const stay = plan.open[0];
      if (!stay) throw new Error("no open stay");
      // A guest presses it after choosing dates: each date stays on one line, so the bar keeps its height.
      for (const query of ["", `?checkIn=${stay.checkIn}&checkOut=${stay.checkOut}`]) {
        for (const [width, height] of [
          [375, 667],
          [390, 664],
          [360, 640],
          [320, 568],
        ] as const) {
          const at = `${width}×${height}${query}`;
          await page.setViewportSize({ width, height });
          await page.goto(`/${locale}${query}`);
          await expect(cta).toBeVisible();
          if (query) {
            // Without its year on the screen; whole for screen readers.
            const [checkIn, checkOut] = [stay.checkIn, stay.checkOut].map((date) =>
              formatDate(date, locale).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
            );
            const name = new RegExp(`${checkIn}.*${checkOut}`);
            await expect(page.locator("#hero-search-dates")).toHaveAccessibleName(name);
          }
          const [button, top] = [await cta.boundingBox(), await bar.boundingBox()];
          expect(button && top, at).toBeTruthy();
          expect((button?.y ?? 0) + (button?.height ?? 0), at).toBeLessThanOrEqual(top?.y ?? 0);
          await expectUncovered(cta);
        }
      }
    });

    test("social proof comes from the seeded reviews and says they are samples", async ({
      page,
      request,
      isMobile,
    }) => {
      const { properties, rating } = await apiProperties(request);
      expect(rating?.includesSamples).toBe(true);
      const reviews = (await Promise.all(properties.map((property) => apiReviews(request, property.slug)))).flat();
      const readable = new Set(
        reviews.map((review) =>
          review.locale === locale ? review.body : review.bodyTranslations && localize(review.bodyTranslations, locale),
        ),
      );
      await page.goto(`/${locale}`);
      const proof = page.locator("[data-social-proof]");
      const badge = proof.locator("[data-rating-kind]").first();
      await expect(badge).toHaveAttribute("data-rating-kind", "sample");
      await expect(badge).toContainText(rating?.average.toFixed(1) ?? "missing");
      await expect(badge).toContainText(text(locale, "search", "rating.sample", { count: rating?.count ?? 0 }));
      await expect(badge).not.toContainText(text(locale, "search", "rating.verified", { count: rating?.count ?? 0 }));
      // The building's own rating, said as such: never "across 1 building".
      const [building] = properties;
      expect(properties).toHaveLength(1);
      await expect(proof).toContainText(
        text(locale, "home", "socialProof.single", {
          name: localize(building?.name ?? { en: "", ja: "", "zh-CN": "", "zh-TW": "", ko: "" }, locale),
        }),
      );

      const slides = proof.getByRole("list", { name: text(locale, "home", "socialProof.quotesLabel") });
      const quotes = slides.locator("blockquote");
      await expect(quotes).toHaveCount(3);
      for (const quote of await quotes.all()) {
        // A short quote is the review's first whole sentences.
        const shown = await quote.innerText();
        expect([...readable].some((review) => review?.startsWith(shown) && /[.!?。！？]$/.test(shown))).toBe(true);
        await expect(quote).toHaveAttribute("lang", locale);
      }
      await expect(slides.getByText(text(locale, "search", "reviews.sampleBadge"), { exact: true })).toHaveCount(3);
      await expect(slides.locator("..").getByText("01 / 03")).toBeVisible();

      // Every review, newest first and in full, a tap away: the building's page shows none.
      const all = await apiAllReviews(request, building?.slug ?? "");
      const more = proof.locator("[data-all-reviews]");
      const list = more.getByRole("list", { name: text(locale, "home", "socialProof.title") });
      await expect(list).toBeHidden();
      await more.getByText(text(locale, "home", "socialProof.allReviews"), { exact: true }).click();
      await expect(list).toBeVisible();
      await expect(list.locator("[data-review-id]")).toHaveCount(all.length);
      expect(
        await list.locator("[data-review-id]").evaluateAll((shown) => shown.map((one) => one.dataset.reviewId)),
      ).toEqual(all.map((review) => review.id));
      await expect(more).toContainText(text(locale, "search", "reviews.sampleNote"));

      // Whole at every width, one at a time.
      for (const width of isMobile ? [] : [640, 768, 1024, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        for (const quote of await quotes.all()) {
          expect(await quote.evaluate((shown) => shown.scrollHeight <= shown.clientHeight), `${width} px`).toBe(true);
        }
      }
      for (const quote of await quotes.all()) {
        expect(await quote.evaluate((shown) => shown.scrollHeight <= shown.clientHeight)).toBe(true);
      }
    });

    test("the place list stays visible when map tiles are blocked", async ({ page, request }) => {
      const [first] = (await apiProperties(request)).properties;
      const [place] = (await apiDetail(request, first?.slug ?? "")).nearby;
      const errors = await watchForErrors(page);
      await blockTiles(page);
      await page.goto(`/${locale}`);
      // One building: its places, with no tabs to choose between.
      const panel = page.locator("section[aria-labelledby='location-title']");
      await expect(panel.getByRole("tab")).toHaveCount(0);
      const places = panel.locator("[data-places]");
      await places.scrollIntoViewIfNeeded();
      await expect(places).toBeVisible();
      await expect(places.locator("li").first()).toBeVisible();
      await expect(places.locator("li").first()).toContainText(
        localize(place?.name ?? { en: "", ja: "", "zh-CN": "", "zh-TW": "", ko: "" }, locale),
      );
      await expect(places.locator("li").first()).toContainText(
        text(locale, "search", place?.mode === "drive" ? "location.drive" : "location.walk", {
          minutes: place?.minutes ?? 0,
        }),
      );
      await expect(panel.locator("[data-map-state]")).toHaveAttribute("data-map-state", "failed");
      await expect(panel.getByText(text(locale, "search", "location.tilesFailed"))).toBeVisible();
      await expect(places).toBeVisible();
      expect(errors.filter((error) => !isTileError(error))).toEqual([]);
    });
  });
}

test("Leaflet loads only when the map comes into view, then shows tiles and numbered places", async ({ page }) => {
  const errors = await watchForErrors(page);
  const tiles = await serveTiles(page);
  await page.goto("/en");
  await page.waitForLoadState("networkidle");
  const map = page.locator("section[aria-labelledby='location-title'] [data-map-state]");
  await expect(map).toHaveAttribute("data-map-state", "waiting");
  expect(tiles()).toBe(0);
  expect(await page.evaluate(() => document.querySelector(".leaflet-container"))).toBeNull();

  await map.scrollIntoViewIfNeeded();
  await expect(map).toHaveAttribute("data-map-state", "ready");
  await expect(map.locator(".leaflet-marker-icon")).not.toHaveCount(0);
  // The place list is what keyboards and screen readers use: the markers are no tab stops.
  expect(
    await map
      .locator(".leaflet-marker-icon")
      .evaluateAll((markers) => markers.map((one) => (one as HTMLElement).tabIndex).filter((index) => index >= 0)),
  ).toEqual([]);
  await expect(map.locator(".leaflet-control-attribution")).toContainText("OpenStreetMap");
  await expect.poll(tiles).toBeGreaterThan(0);
  // The map keeps its own colors (the owner's choice): no filter on its tiles.
  await expect(map.locator("img.leaflet-tile").first()).toBeAttached();
  expect(
    await map.evaluate((element) =>
      [element.querySelector(".leaflet-tile-pane"), element.querySelector("img.leaflet-tile")].map(
        (one) => one && getComputedStyle(one).filter,
      ),
    ),
  ).toEqual(["none", "none"]);
  await page.waitForLoadState("networkidle");
  expect(errors).toEqual([]);
});

test("one tile that fails to load does not mark the map as failed", async ({ page }) => {
  await page.addInitScript(() => {
    const counted = window as unknown as { tileErrors: number };
    counted.tileErrors = 0;
    document.addEventListener(
      "error",
      (e) => (e.target as Element).matches?.(".leaflet-tile") && counted.tileErrors++,
      true,
    );
  });
  const tiles = await serveTiles(page, 1);
  await page.goto("/en");
  const map = page.locator("section[aria-labelledby='location-title'] [data-map-state]");
  await map.scrollIntoViewIfNeeded();
  await expect.poll(tiles).toBeGreaterThan(1);
  await expect.poll(() => page.evaluate(() => (window as unknown as { tileErrors: number }).tileErrors)).toBe(1);
  await expect
    .poll(() =>
      map.evaluate((el) => [...el.querySelectorAll<HTMLImageElement>("img.leaflet-tile")].every((i) => i.complete)),
    )
    .toBe(true);
  // Let React apply whatever the tile events set.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0))));
  await expect(map.locator(".leaflet-tile-loaded")).not.toHaveCount(0);
  await expect(map).toHaveAttribute("data-map-state", "ready");
  await expect(page.getByText(text("en", "search", "location.tilesFailed"))).toHaveCount(0);
});

test("the hero with the booking form, then the rooms, the reviews and the neighborhood; no perks", async ({ page }) => {
  await page.goto("/en");
  expect(await homeSections(page)).toEqual(HOME_ORDER);
  await expect(page.locator("[data-social-proof]")).toHaveAttribute("aria-labelledby", "reviews-title");
  await expect(page.locator("#reviews-title")).toHaveText(text("en", "home", "socialProof.title"));
});

// No quote has a control, so the row itself is a tab stop (axe: scrollable-region-focusable).
test("a keyboard reaches the guest quotes after the rooms and moves through them with the arrow keys", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "keyboard");
  await page.goto("/en");
  const slides = page.getByRole("list", { name: text("en", "home", "socialProof.quotesLabel") });
  await expect(slides).toHaveAttribute("tabindex", "0");
  const lastRoom = page.locator("[data-room-teaser] a").last();
  // After load, the rooms can still be in React's hidden streamed segment, where nothing takes focus.
  await expect(lastRoom).toBeVisible();
  await lastRoom.focus();
  await page.keyboard.press("Tab");
  await expect(slides).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => slides.evaluate((row) => Math.round(row.scrollLeft / row.clientWidth))).toBe(1);
});

// Japanese, the default, has no spaces: without its parts a phone broke "ソファベッド1 / 台" and "ソファベッ / ド1台".
test("on phones each room's guests and beds wrap between their parts, never inside a count", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "phones only");
  for (const locale of LOCALES) {
    await page.goto(`/${locale}`);
    const lines = page.locator("[data-room-teaser] p:has([data-part])");
    await expect(lines).toHaveCount(3);
    for (const width of [320, 344, 360, 375, 390, 414]) {
      await page.setViewportSize({ width, height: 800 });
      for (const line of await lines.all()) await expectWrapsBetweenParts(line, `${locale} at ${width} px`);
    }
  }
});

test("the building's rooms, top tier first, each lead to its card on the building's page with the stay", async ({
  page,
  request,
}) => {
  const detail = await apiDetail(request, BUILDING);
  await page.goto("/en?checkIn=2027-01-01&guests=3");
  const section = page.locator("section[aria-labelledby='stays-title']");
  await expect(section.getByRole("heading", { level: 2 })).toHaveText(text("en", "home", "stays.roomsTitle"));
  const rooms = section.locator("[data-room-teaser]");
  await expect(rooms).toHaveCount(detail.roomTypes.length);
  await expect(rooms.first().getByRole("heading", { level: 3 })).toHaveText(topTierName("en"));
  await expect(rooms.first()).toContainText(text("en", "stays", "tiers.top"));
  // A bad date in the URL is left out; the guests go on.
  await expect(rooms.first().getByRole("link")).toHaveAttribute(
    "href",
    `/en/stays/${BUILDING}?guests=3&rooms=1#room-royal-family-suite`,
  );
  await rooms.nth(1).getByRole("link").click();
  await expect(page).toHaveURL(`/en/stays/${BUILDING}?guests=3&rooms=1#room-large-family-suite`);
  await expect(page.locator("#room-large-family-suite")).toBeInViewport();
});
