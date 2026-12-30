import { localize } from "@gahyki/thehotel/client";
import type { RoomOffer } from "@gahyki/thehotel/search";
import { formatYen } from "../../src/lib/price.ts";
import { watchForErrors } from "../support/errors";
import { text } from "../support/messages";
import { LOCALES, plan } from "../support/plan";
import { expect, test } from "../support/test";
import { serveTiles } from "../support/tiles";
import { apiSearch, query } from "./support";

const lowest = (offers: RoomOffer[]) => Math.min(...offers.flatMap((o) => o.ratePlans.map((p) => p.quote.totalYen)));

for (const [index, locale] of LOCALES.entries()) {
  test.describe(locale, () => {
    test("results show the lowest tax-inclusive total in yen in the locale's form", async ({ page, request }) => {
      const stay = plan.open[index] ?? plan.open[0];
      if (!stay) throw new Error("no open stay");
      const errors = await watchForErrors(page);
      await serveTiles(page);
      const result = await apiSearch(request, stay, "&adults=2&rooms=1");
      expect(result.hits.length).toBeGreaterThan(0);
      await page.goto(`/${locale}/search?${query(stay, "&guests=2&rooms=1")}`);
      await expect(page.locator("[data-result]")).toHaveCount(result.hits.length);
      const taxIncluded = text(locale, "common", "price.taxIncluded");
      for (const hit of result.hits) {
        const card = page.locator(`[data-result="${hit.slug}"]`);
        await expect(card.getByRole("heading", { level: 3 })).toHaveText(localize(hit.name, locale));
        const total = card.locator("[data-total]");
        await expect(total).toContainText(formatYen(lowest(hit.offers), locale));
        await expect(total).toContainText(taxIncluded);
        const tiers = card.locator("[data-tier]");
        // Each tier's price is the whole stay's, like the card's total.
        for (const tier of await tiers.all()) await expect(tier).toContainText(text(locale, "common", "price.total"));
        if (hit.offers.some((offer) => offer.tier.kind === "double_king")) {
          await expect(tiers.first()).toHaveAttribute("data-tier", "double_king");
        }
      }
      expect(formatYen(1000, locale)).toMatch(
        { en: /^¥/, ja: /^￥/, "zh-CN": /^JP¥/, "zh-TW": /^¥/, ko: /^JP¥/ }[locale],
      );
      await page.waitForLoadState("networkidle");
      expect(errors).toEqual([]);
    });

    test("29 February 2027 in the URL shows the translated error on the date field", async ({ page }) => {
      await page.goto(`/${locale}/search?checkIn=2027-02-29&checkOut=2027-03-02`);
      const form = page.getByRole("form", { name: text(locale, "search", "form.label") });
      await expect(form.getByText(text(locale, "search", "errors.dateInvalid"))).toBeVisible();
      await expect(form.locator('button[aria-haspopup="dialog"]')).toHaveAttribute("aria-invalid", "true");
      await expect(page.locator("[data-result]")).toHaveCount(0);
    });

    test("reversed dates in the URL show the translated error on check-out", async ({ page }) => {
      const stay = plan.open[0];
      if (!stay) throw new Error("no open stay");
      await page.goto(`/${locale}/search?checkIn=${stay.checkOut}&checkOut=${stay.checkIn}`);
      const form = page.getByRole("form", { name: text(locale, "search", "form.label") });
      const error = form.getByText(text(locale, "search", "errors.checkOutNotAfterCheckIn"));
      await expect(error).toBeVisible();
      await expect(error.locator("..")).toContainText(text(locale, "search", "form.checkOut"));
      await expect(page.locator("[data-result]")).toHaveCount(0);
    });
  });
}

test("'Only N left' appears exactly where TheHotel marks an offer scarce", async ({ page, request }) => {
  const result = await apiSearch(request, plan.oneLeft, "&adults=2&rooms=1");
  await page.goto(`/en/search?${query(plan.oneLeft, "&guests=2&rooms=1")}`);
  const beach = page.locator('[data-result="araha-beach"] [data-tier="double_king"]');
  await expect(beach).toContainText(text("en", "search", "results.onlyLeft", { count: 1 }));
  for (const hit of result.hits) {
    for (const offer of hit.offers) {
      const row = page.locator(`[data-result="${hit.slug}"] [data-tier="${offer.tier.kind}"]`);
      const label = text("en", "search", "results.onlyLeft", { count: offer.availableRooms });
      if (offer.scarce) await expect(row).toContainText(label);
      else await expect(row).not.toContainText("Only");
    }
  }
});

test("a property sold out tonight is listed as having no matching rooms, not as a result", async ({ page }) => {
  await page.goto(`/en/search?${query(plan.soldOut.americanVillage)}`);
  await expect(page.getByRole("heading", { name: text("en", "search", "results.unavailableTitle") })).toBeVisible();
  await expect(page.locator('[data-unavailable="american-village"]')).toBeVisible();
  await expect(page.locator('[data-result="american-village"]')).toHaveCount(0);
  await expect(page.locator("[data-result]").first()).toBeVisible();
});

test("a property without the room class asked for is listed apart, though its other rooms are free", async ({
  page,
}) => {
  const stay = plan.soldOut.arahaBeachDoubleKing;
  test.skip(!stay, "needs 29 February inside the horizon");
  if (!stay) return;
  await page.goto(`/en/search?${query(stay, "&guests=2&rooms=1&tier=double_king")}`);
  await expect(page.getByRole("heading", { name: text("en", "search", "results.unavailableTitle") })).toBeVisible();
  await expect(page.locator('[data-unavailable="araha-beach"]')).toBeVisible();
  await expect(page.locator('[data-result="araha-beach"]')).toHaveCount(0);

  await page.goto(`/en/search?${query(stay, "&guests=2&rooms=1")}`);
  const beach = page.locator('[data-result="araha-beach"]');
  await expect(beach.locator("[data-tier]").first()).toBeVisible();
  await expect(beach.locator('[data-tier="double_king"]')).toHaveCount(0);
});

test("a party too big for one room gets no result and advice that fits", async ({ page }) => {
  const stay = plan.open[3];
  if (!stay) throw new Error("no open stay");
  await page.goto(`/en/search?${query(stay, "&guests=8&rooms=1")}`);
  await expect(page.locator("[data-result]")).toHaveCount(0);
  await expect(page.getByText(text("en", "search", "results.none"))).toBeVisible();
  await expect(page.locator("[data-unavailable]")).toHaveCount(3);
  await page.goto(`/en/search?${query(stay, "&guests=8&rooms=2")}`);
  await expect(page.locator("[data-result]").first()).toBeVisible();
});

test("fewer guests than rooms brings the rooms down and greys out the rest", async ({ page }) => {
  await page.goto("/en/search");
  const form = page.getByRole("form", { name: text("en", "search", "form.label") });
  const rooms = form.getByLabel(text("en", "search", "form.rooms"), { exact: true });
  await rooms.selectOption("2");
  await form.getByLabel(text("en", "search", "form.guests"), { exact: true }).selectOption("1");
  await expect(rooms).toHaveValue("1");
  await expect(rooms.locator("option:disabled")).toHaveText(["2", "3", "4"]);
});

test("the minimum tier and the region filter the results", async ({ page }) => {
  const stay = plan.open[1];
  if (!stay) throw new Error("no open stay");
  await page.goto(`/en/search?${query(stay, "&guests=2&rooms=1&tier=double_king")}`);
  const tiers = page.locator("[data-tier]");
  await expect(tiers.first()).toBeVisible();
  for (const tier of await tiers.all()) await expect(tier).toHaveAttribute("data-tier", "double_king");

  await page.goto(`/en/search?${query(stay, "&guests=2&rooms=1&region=miyako")}`);
  await expect(page.locator("[data-result]")).toHaveCount(1);
  await expect(page.locator('[data-result="miyakojima"]')).toBeVisible();
});

test("changing the form searches again with the new URL", async ({ page }) => {
  const stay = plan.open[2];
  if (!stay) throw new Error("no open stay");
  await page.goto(`/ko/search?${query(stay, "&guests=2&rooms=1")}`);
  await page.getByLabel(text("ko", "search", "form.guests"), { exact: true }).selectOption("4");
  await page.getByLabel(text("ko", "search", "form.tier"), { exact: true }).selectOption("suite");
  await page.getByRole("button", { name: text("ko", "search", "form.submit"), exact: true }).click();
  await expect(page).toHaveURL(`/ko/search?${query(stay, "&guests=4&rooms=1&tier=suite")}`);
  await expect(page.locator("[data-result]").first()).toBeVisible();
  await expect(page.getByLabel(text("ko", "search", "form.guests"), { exact: true })).toHaveValue("4");
});

test("without dates the page asks for them and lists every apartment", async ({ page }) => {
  await page.goto("/zh-TW/search");
  await expect(page.getByRole("heading", { name: text("zh-TW", "search", "results.pickDates") })).toBeVisible();
  await expect(page.locator("[data-stay]")).toHaveCount(3);
});
