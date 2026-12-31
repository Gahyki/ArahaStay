import { localToInstant } from "@gahyki/thehotel/dates";
import { devices, type Locator, type Page } from "@playwright/test";
import { SITE_TIME_ZONE } from "../../src/i18n/hotel";
import { isId } from "../../src/lib/ids.ts";
import { watchForErrors } from "../support/errors";
import { expectLeftOf, NARROW_PHONE } from "../support/layout";
import { text } from "../support/messages";
import { BUILDING, LOCALES, openStay, plan, roomCard, topTierName, yen } from "../support/plan";
import { expect, test } from "../support/test";
import { stayUrl } from "./support";

// The top tier, the Royal Family Suite, is one unit (501 and 502 together): every open night it is the last one, and
// it never says "Only 1 left", since no unit of it was taken.
const topRoom = (page: Page) => page.locator(roomCard("royal-family-suite"));
const cardBook = (page: Page) => topRoom(page).locator("[data-rate-plan]").first().getByRole("button");
const barBook = (page: Page) => page.locator('[data-bottom-bar="page"]').getByRole("button", { name: /予約する|Book/ });

test("last room: two guests book at once; one goes on to step 3, the other is told it was just booked", async ({
  browser,
  isMobile,
}, testInfo) => {
  // One last-room night per project and retry (lanes 0 to 7), so no two runs race for the same room.
  const lane = (testInfo.project.name === "mobile" ? 4 : 0) + Math.min(testInfo.retry, 3);
  const stay = plan.lastRoom[lane];
  if (!stay) throw new Error(`no last-room night ${lane}`);
  const device = devices[isMobile ? "Pixel 7" : "Desktop Chrome"];
  const contexts = await Promise.all(
    [0, 1].map(() => browser.newContext({ ...device, baseURL: testInfo.project.use.baseURL })),
  );
  try {
    const pages = await Promise.all(contexts.map((context) => context.newPage()));
    const errors = await Promise.all(pages.map((page) => watchForErrors(page)));
    for (const page of pages) {
      await page.goto(stayUrl("en", BUILDING, stay));
      await expect(topRoom(page).locator("[data-rate-plan]")).not.toHaveCount(0);
      await expect(topRoom(page)).not.toContainText(/Only \d+ left/);
      // The notice's live region is in the accessibility tree before anything lands in it.
      await expect(page.locator("#rooms").getByRole("status")).toHaveCount(1);
    }
    // On phones one guest books from the bottom bar (its default is the top tier) and the other from the card.
    const buttons: Locator[] = isMobile ? [barBook(pages[0] as Page), cardBook(pages[1] as Page)] : pages.map(cardBook);
    const plans = isMobile
      ? [await chosenPlan(pages[0] as Page), await cardPlan(pages[1] as Page)]
      : await Promise.all(pages.map(cardPlan));
    const totals = await Promise.all(pages.map((page, index) => planTotal(page, plans[index] ?? null)));
    await Promise.all(buttons.map((button) => button.click()));

    const state = async (page: Page) =>
      /^\/en\/book\/[0-9a-f-]{36}$/.test(new URL(page.url()).pathname)
        ? "held"
        : (await page.locator('[data-notice="just_booked"]').isVisible())
          ? "just_booked"
          : "pending";
    await expect
      .poll(async () => (await Promise.all(pages.map(state))).sort(), { timeout: 20_000 })
      .toEqual(["held", "just_booked"]);
    const winner = (await state(pages[0] as Page)) === "held" ? 0 : 1;
    const [held, refused] = [pages[winner] as Page, pages[1 - winner] as Page];

    // The winner's hold is real, is for the plan it chose, and costs the tax-inclusive total its card showed.
    const holdId = new URL(held.url()).pathname.split("/").at(-1) ?? "";
    expect(isId(holdId)).toBe(true);
    const hold = await held.request.get(`/api/hotel/holds/${holdId}`);
    expect(hold.status()).toBe(200);
    expect((await hold.json()).data).toMatchObject({
      status: "active",
      ratePlanId: plans[winner],
      stay,
      quote: { total: totals[winner] },
    });

    // The other guest reads why, and the offers have reloaded: the top tier is gone, the other rooms are still on sale.
    const notice = refused.locator('[data-notice="just_booked"]');
    await expect(notice).toContainText(text("en", "stays", "notices.justBooked.title"));
    await expect(notice).toContainText(text("en", "stays", "notices.justBooked.room", { room: topTierName("en") }));
    await expect(topRoom(refused).locator("[data-unavailable]")).toHaveText(text("en", "stays", "rooms.soldOut"));
    await expect(topRoom(refused).locator("[data-rate-plan]")).toHaveCount(0);
    await expect(refused.locator(`${roomCard("family-suite")} [data-rate-plan]`)).not.toHaveCount(0);
    if (isMobile) {
      const bar = refused.locator('[data-bottom-bar="page"]');
      await expect(bar).toContainText(yen(await selectedTotal(refused), "en"));
    }
    // The refused hold is a 409, which Chrome logs as a failed resource.
    expect(errors[1 - winner]?.filter((error) => !error.includes("status of 409"))).toEqual([]);
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});

test("Back from step 3, then Book again: the guest goes on with their own hold, not 'someone just booked it'", async ({
  page,
  isMobile,
}) => {
  const errors = await watchForErrors(page);
  // The last two last-room nights, one per project; the holds are released at the end, so a retry can use them again.
  const stay = plan.lastRoom[8 + (isMobile ? 1 : 0)];
  if (!stay) throw new Error("no last-room night");
  await page.goto(stayUrl("en", BUILDING, stay));
  await expect(topRoom(page).locator("[data-rate-plan]")).not.toHaveCount(0);
  const first = await cardPlan(page);
  await cardBook(page).click();
  await page.waitForURL(/\/en\/book\/[0-9a-f-]{36}$/);
  const holdId = new URL(page.url()).pathname.split("/").at(-1) ?? "";
  const holdIds = [holdId];
  try {
    await page.goBack();
    await cardBook(page).click();
    await expect(page).toHaveURL(`/en/book/${holdId}`);
    await expect(page.getByTestId("hold-countdown")).toBeVisible();

    // Another party for the same unit, as the page sends it after Back: TheHotel has no unit left but the guest's own,
    // so the new hold replaces it and gives it back. (The top tier has one plan, so the page offers nothing else to
    // click; src/server/hold-replace.ts.)
    const again = await page.request.post("/api/hotel/holds?locale=en", {
      data: { ratePlanId: first, ...stay, adults: 3, children: 0, rooms: 1 },
    });
    expect(again.status()).toBe(201);
    const replacing = (await again.json()).data.id as string;
    holdIds.push(replacing);
    const holdOf = async (id: string) => (await (await page.request.get(`/api/hotel/holds/${id}`)).json()).data;
    expect(await holdOf(holdId)).toMatchObject({ status: "released", ratePlanId: first });
    expect(await holdOf(replacing)).toMatchObject({
      status: "active",
      ratePlanId: first,
      stay,
      occupancy: { adults: 3 },
    });
    expect(errors).toEqual([]);
  } finally {
    for (const id of holdIds) await page.request.delete(`/api/hotel/holds/${id}`);
  }
});

test("on the narrowest phone the bar's total ends before Book, in every language", async ({
  page,
  isMobile,
}, testInfo) => {
  test.skip(!isMobile, "phones only");
  await page.setViewportSize({ ...NARROW_PHONE });
  for (const locale of LOCALES) {
    // The top tier is chosen first: the dearest total.
    await page.goto(stayUrl(locale, BUILDING, openStay("stays", 1, testInfo)));
    const bar = page.locator('[data-bottom-bar="page"]');
    await expectLeftOf(bar.getByTestId("bar-total").locator("[data-price-amount]"), bar.getByRole("button").last());
    // Beside Book, the switcher is down to its globe.
    expect((await bar.locator("[popovertarget] span[lang]").boundingBox())?.width).toBeLessThanOrEqual(1);
    // Nothing on the page (the stay line's unbreakable dates, say) pushes it wider than the phone.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(NARROW_PHONE.width);
  }
});

test("the phone's bottom bar keeps the dates, the selected total and Book within thumb reach", async ({
  page,
  isMobile,
}, testInfo) => {
  test.skip(!isMobile, "phones only");
  const errors = await watchForErrors(page);
  const stay = openStay("stays", 1, testInfo);
  await page.goto(stayUrl("ja", BUILDING, stay));
  const bar = page.locator('[data-bottom-bar="page"]');
  await expect(bar).toBeVisible();
  await expect(page.locator('[data-bottom-bar="default"]')).toBeHidden();

  const short = (date: string) =>
    new Intl.DateTimeFormat("ja", { month: "short", day: "numeric", timeZone: "Asia/Tokyo" }).format(
      localToInstant(date as never, "12:00", SITE_TIME_ZONE),
    );
  await expect(bar).toContainText(`${short(stay.checkIn)}〜${short(stay.checkOut)}`);
  await expect(bar).toContainText(yen(await selectedTotal(page), "ja"));

  // Choosing another plan moves the bar's total with it.
  const other = page.locator(`${roomCard("family-suite")} [data-rate-plan]`).first();
  await other.locator("label").click();
  await expect(other.locator('input[type="radio"]')).toBeChecked();
  const total = Number(await other.locator("[data-total]").getAttribute("data-total"));
  await expect(bar).toContainText(yen(total, "ja"));
  // It also names the room Book holds.
  const room = await page.locator(`${roomCard("family-suite")}-name`).innerText();
  await expect(bar.getByTestId("bar-selection")).toContainText(room.trim());

  const viewport = page.viewportSize();
  if (!viewport) throw new Error("no viewport");
  const book = barBook(page);
  await expect(book).toBeVisible();
  const box = await book.boundingBox();
  if (!box) throw new Error("Book has no box");
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.y).toBeGreaterThan(viewport.height * 0.75);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
  // The bar stays put while the guest scrolls through the rooms.
  await page.mouse.wheel(0, 2000);
  await expect(book).toBeInViewport();
  await page.waitForLoadState("networkidle");
  expect(errors).toEqual([]);
});

async function cardPlan(page: Page): Promise<string | null> {
  return topRoom(page).locator("[data-rate-plan]").first().getAttribute("data-rate-plan");
}

async function chosenPlan(page: Page): Promise<string | null> {
  return page.locator("[data-rate-plan]:has(input:checked)").getAttribute("data-rate-plan");
}

async function planTotal(page: Page, ratePlanId: string | null): Promise<number> {
  if (!ratePlanId) throw new Error("no rate plan");
  return Number(await page.locator(`[data-rate-plan="${ratePlanId}"] [data-total]`).getAttribute("data-total"));
}

async function selectedTotal(page: Page): Promise<number> {
  return Number(await page.locator("[data-rate-plan]:has(input:checked) [data-total]").getAttribute("data-total"));
}

test("a hold request that gets no answer says so, and Book works once the network is back", async ({
  page,
}, testInfo) => {
  const errors = await watchForErrors(page, { allowNetworkErrors: true });
  const stay = openStay("stays", 3, testInfo);
  await page.goto(stayUrl("en", BUILDING, stay));
  const book = page.locator("article[data-room]").first().locator("[data-rate-plan]").first().getByRole("button");
  await page.route("**/api/hotel/holds**", (route) => route.abort("internetdisconnected"), { times: 1 });
  await book.click();
  await expect(page.locator('[data-notice="network"]')).toContainText(text("en", "stays", "notices.network"));
  await expect(page).toHaveURL(/\/en\/stays\//);

  await book.click();
  await page.waitForURL(/\/en\/book\/[0-9a-f-]{36}$/);
  expect(errors).toEqual([]);
});
