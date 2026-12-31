import { holdAnyRoom } from "../support/api";
import { bookingsOfHold, cancelBookingsOf, succeeded } from "../support/db";
import { watchForErrors } from "../support/errors";
import { text } from "../support/messages";
import { BUILDING, LOCALES } from "../support/plan";
import { expect, test } from "../support/test";
import { chooseMethod, expectConfirmation, fillGuest, lane, pay, runIndex, secondsLeft } from "./helpers";

// The E2E server runs with one-minute holds (HOTEL_HOLD_MINUTES=1).
for (const locale of LOCALES) {
  test(`${locale}: a one-minute hold runs out on the page and stays expired on the server`, async ({
    page,
  }, testInfo) => {
    test.setTimeout(150_000);
    const errors = await watchForErrors(page);
    const holdId = await holdAnyRoom(
      page.request,
      lane("expiry", runIndex(locale, testInfo)),
      runIndex(locale, testInfo),
      locale,
    );
    await page.goto(`/${locale}/book/${holdId}`);
    await expect(page.getByTestId("hold-countdown")).toHaveText(/\b[01]:\d\d\b/);
    await fillGuest(page, locale);

    const expired = page.getByTestId("screen-expired");
    await expect(expired).toBeVisible({ timeout: 90_000 });
    await expect(expired).toContainText(text(locale, "booking", "screens.expired.title"));
    await expect(expired.getByRole("link", { name: text(locale, "booking", "screens.searchAgain") })).toHaveAttribute(
      "href",
      new RegExp(`/${locale}/stays/${BUILDING}\\?checkIn=\\d{4}-\\d{2}-\\d{2}&checkOut=.*#rooms$`),
    );

    await page.reload();
    await expect(page.getByTestId("screen-expired")).toBeVisible();
    await expect(page.locator("#guest-givenName")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test("en: a payment whose answer was lost is not called expired when the countdown ends", async ({
  page,
}, testInfo) => {
  test.setTimeout(150_000);
  const errors = await watchForErrors(page, { allowNetworkErrors: true });
  const holdId = await holdAnyRoom(
    page.request,
    lane("expiry", runIndex("en", testInfo)),
    runIndex("en", testInfo),
    "en",
  );
  try {
    await page.goto(`/en/book/${holdId}`);
    // The server books and charges (and extends the hold for the payment), but the answer never arrives.
    await page.route(
      (url) => url.pathname === "/api/hotel/bookings",
      async (route) => {
        await route.fetch();
        await route.abort("connectionreset");
      },
      { times: 1 },
    );
    await fillGuest(page, "en");
    await chooseMethod(page, "card");
    await pay(page, testInfo);
    const network = page.getByTestId("screen-network");
    await expect(network).toBeVisible();

    // The page's countdown runs out on the hold it knew; the booking may have gone through, so Check again stays.
    await expect(page.getByText(text("en", "booking", "countdown.ended"))).toBeVisible({ timeout: 90_000 });
    await expect(network).toBeVisible();
    await expect(page.getByTestId("screen-expired")).toHaveCount(0);
    await network.getByRole("button", { name: text("en", "booking", "screens.checkAgain") }).click();
    await expectConfirmation(page, "en");

    const bookings = await bookingsOfHold(holdId);
    expect(bookings).toHaveLength(1);
    expect(bookings[0] && succeeded(bookings[0], "authorize")).toBe(1);
    expect(errors).toEqual([]);
  } finally {
    await cancelBookingsOf(holdId);
  }
});

test("en: a decline that lands after the countdown ran out ends the hold on the page", async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  const errors = await watchForErrors(page);
  const holdId = await holdAnyRoom(
    page.request,
    lane("decline", runIndex("en", testInfo)),
    runIndex("en", testInfo),
    "en",
  );
  // The page's clock jumps to the end of the countdown; TheHotel's runs as it does, so the retry is still sent.
  await page.clock.install();
  await page.goto(`/en/book/${holdId}?mockPayment=decline:insufficient_funds`);
  await fillGuest(page, "en");
  await chooseMethod(page, "card");
  await pay(page, testInfo);
  const declined = page.getByTestId("screen-declined");
  await expect(declined).toBeVisible();
  await page.clock.fastForward((await secondsLeft(page)) * 1000 - 3000);
  await expect(page.getByTestId("hold-countdown")).toHaveText(/\b0:0[1-4]\b/);

  // The retry is declined too; its answer reaches the page only after the countdown has run out.
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  let answered = () => {};
  const fetched = new Promise<void>((resolve) => {
    answered = resolve;
  });
  await page.route(
    (url) => /^\/api\/hotel\/bookings\/[^/]+\/payment$/.test(url.pathname),
    async (route) => {
      const headers = { ...route.request().headers(), "x-mock-payment": "decline:card_declined" };
      const response = await route.fetch({ headers });
      answered();
      await released;
      await route.fulfill({ response });
    },
    { times: 1 },
  );
  await pay(page, testInfo);
  await fetched;
  await page.clock.fastForward(10_000);
  await expect(page.getByText(text("en", "booking", "countdown.ended"))).toBeVisible();
  release();

  await expect(page.getByTestId("screen-expired")).toBeVisible();
  await expect(declined).toHaveCount(0);
  const [booking, ...more] = await bookingsOfHold(holdId);
  expect(more).toEqual([]);
  expect(booking?.payment.declines).toBe(2);
  expect(errors).toEqual([]);
});

test("en: once the countdown ran out, a payment still in progress is asked about once", async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  // Every re-check is answered PAYMENT_IN_PROGRESS (409) here, in place of TheHotel.
  const errors = await watchForErrors(page, { allowNetworkErrors: true });
  const holdId = await holdAnyRoom(
    page.request,
    lane("timeout", runIndex("en", testInfo)),
    runIndex("en", testInfo),
    "en",
  );
  await page.clock.install();
  await page.goto(`/en/book/${holdId}?mockPayment=timeout`);
  let rechecks = 0;
  await page.route(
    (url) => /^\/api\/hotel\/bookings\/[^/]+\/payment$/.test(url.pathname),
    async (route) => {
      rechecks += 1;
      const bookingId = new URL(route.request().url()).pathname.split("/")[4];
      await route.fulfill({ status: 409, json: { error: { code: "PAYMENT_IN_PROGRESS", details: { bookingId } } } });
    },
  );
  await fillGuest(page, "en");
  await chooseMethod(page, "card");
  await pay(page, testInfo);
  await expect(page.getByTestId("screen-pending")).toBeVisible({ timeout: 15_000 });
  // The timeout's one automatic re-check, 3 seconds later.
  const inProgress = page.getByTestId("screen-in_progress");
  await expect(inProgress).toBeVisible({ timeout: 15_000 });
  expect(rechecks).toBe(1);

  await page.clock.fastForward((await secondsLeft(page)) * 1000 + 1000);
  await expect(page.getByText(text("en", "booking", "countdown.ended"))).toBeVisible();
  await expect.poll(() => rechecks).toBe(2);
  // Still in progress: the page keeps that screen, and the next re-check is the guest's Check again.
  await page.waitForTimeout(2000);
  await expect(inProgress).toBeVisible();
  expect(rechecks).toBe(2);
  expect(errors).toEqual([]);
});
