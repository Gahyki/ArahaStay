import { formatHotelDate } from "@gahyki/thehotel/client";
import type { Page, TestInfo } from "@playwright/test";
import { formatYen } from "../../src/lib/price.ts";
import { chooseMethod, expectConfirmation, fillGuest, pay } from "../booking/helpers";
import { pickDay } from "../search/support";
import { bookingOf, cancelBookingsOf } from "../support/db";
import { watchForErrors } from "../support/errors";
import { waitForEmail } from "../support/mail";
import { text } from "../support/messages";
import { BUILDING, LOCALES, type Locale, openStay, topTierName } from "../support/plan";
import { expect, test } from "../support/test";

// The whole booking as a guest makes it, from the home page's date picker to the confirmation email, in every
// language: dates on the home page (step 1), the building's rooms (step 2), details and payment (step 3). Each run
// books the top tier on a night of its own.

const flat = (value: string) => value.replace(/\s+/g, " ").trim();
/** A same-site path without its locale, so the language switcher's links count as the page itself. */
const unlocalized = (url: URL) => `${url.pathname.replace(/^\/[a-zA-Z-]+(?=\/|$)/, "")}${url.search}`;

async function expectStep(page: Page, locale: Locale, step: "dates" | "room" | "details") {
  await expect(page.locator('nav [aria-current="step"]')).toContainText(text(locale, "booking", `steps.${step}`));
}

function bookDirect(page: Page, testInfo: TestInfo) {
  const bar = testInfo.project.name === "mobile" ? page.locator('[data-bottom-bar="default"]') : page.locator("header");
  return bar.getByRole("link", { name: text("en", "common", "bookDirect") });
}

for (const [index, locale] of LOCALES.entries()) {
  test(`${locale}: home, rooms and payment end on a confirmation, an email and a stored booking`, async ({
    page,
  }, testInfo) => {
    const errors = await watchForErrors(page);
    const stay = openStay("journey", index, testInfo);

    // Step 1: dates in the hero, then Check availability, straight to the building's rooms: never by the search.
    const searched: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.endsWith("/search")) searched.push(request.url());
    });
    await page.goto(`/${locale}`);
    await expectStep(page, locale, "dates");
    await page.locator("#hero-search-dates").click();
    const calendar = page.locator("#hero-search-dates-calendar");
    await pickDay(calendar, locale, stay.checkIn);
    await pickDay(calendar, locale, stay.checkOut);
    await page.getByRole("button", { name: text(locale, "home", "hero.checkAvailability"), exact: true }).click();
    await expect(page).toHaveURL(
      `/${locale}/stays/${BUILDING}?checkIn=${stay.checkIn}&checkOut=${stay.checkOut}&guests=2&rooms=1#rooms`,
    );

    expect(searched).toEqual([]);

    // Step 2: the top tier first; book its rate plan (from the phone's bottom bar on phones).
    await expectStep(page, locale, "room");
    await expect(page.locator("#rooms")).toBeInViewport();
    const top = page.locator("article[data-room]").first();
    await expect(top.getByRole("heading", { level: 3 })).toHaveText(topTierName(locale));
    const ratePlan = top.locator("[data-rate-plan]").first();
    const totalYen = Number(await ratePlan.locator("[data-total]").getAttribute("data-total"));
    if (testInfo.project.name === "mobile") {
      await ratePlan.locator("label").click();
      const bar = page.locator('[data-bottom-bar="page"]');
      await expect(bar).toContainText(formatYen(totalYen, locale));
      await bar.getByRole("button", { name: new RegExp(`^${text(locale, "stays", "bar.book")}`) }).click();
    } else {
      await ratePlan.getByRole("button", { name: new RegExp(`^${text(locale, "stays", "ratePlan.book")}`) }).click();
    }

    // Step 3: the review shows the same tax-inclusive total and the policy in this language.
    await page.waitForURL(new RegExp(`/${locale}/book/[0-9a-f-]{36}$`));
    const holdId = page.url().split("/").at(-1) as string;
    try {
      await expectStep(page, locale, "details");
      await expect(page.getByTestId("review-total")).toContainText(formatYen(totalYen, locale));
      await expect(page.getByTestId("review-checkIn")).toContainText(formatHotelDate(stay.checkIn, locale));
      // Pages wrap the policy's lines; the email and the stored text keep its line breaks.
      const policy = flat(await page.getByTestId("policy-text").innerText());
      await fillGuest(page, locale);
      await chooseMethod(page, "card");
      await pay(page, testInfo);

      const bookingId = await expectConfirmation(page, locale);
      const reference = (await page.getByTestId("booking-reference").innerText()).trim();
      await expect(page.getByTestId("confirmation-total")).toContainText(formatYen(totalYen, locale));
      await expect(page.getByTestId("confirmation-policy")).toHaveText(policy);

      const email = await waitForEmail({ bookingId, kind: "booking_confirmation" });
      expect([email.locale, email.reference]).toEqual([locale, reference]);
      expect(email.subject).toContain(reference);
      expect(email.text).toContain(formatYen(totalYen, locale));
      expect(flat(email.text)).toContain(policy);

      const booking = await bookingOf(bookingId);
      expect([booking.status, booking.reference, booking.locale]).toEqual(["confirmed", reference, locale]);
      expect([booking.quote.totalYen, booking.policy.locale, flat(booking.policy.text)]).toEqual([
        totalYen,
        locale,
        policy,
      ]);
      await expect.poll(async () => (await bookingOf(bookingId)).payment.paidYen).toBe(totalYen);
      expect(errors).toEqual([]);
    } finally {
      await cancelBookingsOf(holdId);
    }
  });
}

test("Book direct opens the building's rooms with the stay the page has", async ({ page }, testInfo) => {
  const stay = openStay("journey", 5, testInfo);
  await page.goto("/en");
  await expect(bookDirect(page, testInfo)).toHaveAttribute("href", `/en/stays/${BUILDING}#rooms`);
  if (testInfo.project.name !== "mobile") {
    const query = `checkIn=${stay.checkIn}&checkOut=${stay.checkOut}&guests=3&rooms=1`;
    await page.goto(`/en/stays/${BUILDING}?${query}`);
    await expect(bookDirect(page, testInfo)).toHaveAttribute("href", "#rooms");
  }
  // The stay goes with it; anything else in the URL (a region, a campaign tag) stays behind.
  await page.goto(`/en/credits?checkIn=${stay.checkIn}&checkOut=${stay.checkOut}&region=okinawa&utm_source=x`);
  await bookDirect(page, testInfo).click();
  await expect(page).toHaveURL(`/en/stays/${BUILDING}?checkIn=${stay.checkIn}&checkOut=${stay.checkOut}#rooms`);
  await expect(page.locator("[data-rate-plan]").first()).toBeVisible();
});

test("every link on the guest pages leads to a page", async ({ page, request }, testInfo) => {
  const stay = openStay("journey", 6, testInfo);
  const dates = `checkIn=${stay.checkIn}&checkOut=${stay.checkOut}`;
  const sources = [
    "/en",
    `/ko?${dates}`,
    `/ja/stays/${BUILDING}?${dates}`,
    `/en/stays/${BUILDING}`,
    "/zh-CN/credits",
    "/en/no-such-page",
  ];
  const checked = new Set<string>();
  for (const source of sources) {
    await page.goto(source);
    const here = new URL(page.url());
    const hrefs = await page.locator("a[href]").evaluateAll((links) => links.map((a) => (a as HTMLAnchorElement).href));
    for (const href of hrefs) {
      const url = new URL(href);
      // Photo credits and map attribution link to their owners' sites.
      if (url.origin !== here.origin) continue;
      if (unlocalized(url) === unlocalized(here)) {
        if (url.hash) await expect(page.locator(url.hash), `${href} on ${source}`).toHaveCount(1);
        continue;
      }
      const target = `${url.pathname}${url.search}`;
      if (checked.has(target)) continue;
      checked.add(target);
      const response = await request.get(target);
      expect(response.status(), `${target}, linked from ${source}`).toBeLessThan(400);
    }
  }
  expect(checked.size).toBeGreaterThan(10);
});
