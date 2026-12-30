import { holdAnyRoom } from "../support/api";
import { bookingsOfHold, cancelBookingsOf, holdOf } from "../support/db";
import { watchForErrors } from "../support/errors";
import { text } from "../support/messages";
import { expect, test } from "../support/test";
import { chooseMethod, decideAtProvider, expectConfirmation, fillGuest, lane, pay, runIndex } from "./helpers";

// How the page gets back on track: page logic, so English is enough here (the flow specs cover every language).
const isPlace = (url: URL) => url.pathname === "/api/hotel/bookings";
const isRetry = (url: URL) => /^\/api\/hotel\/bookings\/[0-9a-f-]{36}\/payment$/.test(url.pathname);
const changeRoom = text("en", "booking", "summary.changeRoom");

test("Change room gives the hold back, then opens step 2", async ({ page }, testInfo) => {
  const errors = await watchForErrors(page);
  const holdId = await holdAnyRoom(page.request, lane("expiry"), runIndex("en", testInfo), "en");
  await page.goto(`/en/book/${holdId}`);
  await page.getByRole("button", { name: changeRoom }).click();
  await page.waitForURL(/\/en\/stays\/[a-z-]+\?checkIn=\d{4}-\d{2}-\d{2}&checkOut=/);
  expect((await holdOf(holdId)).status).toBe("released");
  expect(errors).toEqual([]);
});

test("Change room in a second tab stays put once the first tab has booked the hold", async ({
  page,
  context,
}, testInfo) => {
  const errors = await watchForErrors(page);
  const holdId = await holdAnyRoom(page.request, lane("expiry"), runIndex("en", testInfo), "en");
  try {
    const second = await context.newPage();
    const secondErrors = await watchForErrors(second, { allowNetworkErrors: true });
    await second.goto(`/en/book/${holdId}`);
    await page.goto(`/en/book/${holdId}`);
    await fillGuest(page, "en");
    await chooseMethod(page, "card");
    await pay(page, testInfo);
    await expectConfirmation(page, "en");

    // TheHotel refuses to release a booked hold (409): the tab stays and shows where the hold stands.
    await second.getByRole("button", { name: changeRoom }).click();
    await expect(second.getByTestId("screen-used")).toBeVisible();
    expect(new URL(second.url()).pathname).toBe(`/en/book/${holdId}`);
    expect((await holdOf(holdId)).status).toBe("converted");
    expect(secondErrors).toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    await cancelBookingsOf(holdId);
  }
});

test("a lost answer to a retry after a decline: Check again resends that retry", async ({ page }, testInfo) => {
  const errors = await watchForErrors(page, { allowNetworkErrors: true });
  const holdId = await holdAnyRoom(page.request, lane("decline"), runIndex("en", testInfo), "en");
  try {
    await page.goto(`/en/book/${holdId}?mockPayment=decline:card_declined`);
    await fillGuest(page, "en");
    await chooseMethod(page, "card");
    await pay(page, testInfo);
    await expect(page.getByTestId("screen-declined")).toBeVisible();
    // Change room would give back a hold the next payment may still use.
    await expect(page.getByRole("button", { name: changeRoom })).toHaveCount(0);

    // The retry never reaches the server. A bare re-check would start another card attempt; the same request pays
    // with Kakao Pay, as the guest chose.
    await page.route(isRetry, (route) => route.abort("connectionreset"), { times: 1 });
    await chooseMethod(page, "kakao_pay");
    await pay(page, testInfo);
    const network = page.getByTestId("screen-network");
    await network.getByRole("button", { name: text("en", "booking", "screens.checkAgain") }).click();
    await decideAtProvider(page, "approve");
    await expectConfirmation(page, "en");

    const bookings = await bookingsOfHold(holdId);
    expect(bookings).toHaveLength(1);
    expect(bookings[0]?.payment.method).toBe("kakao_pay");
    expect(bookings[0]?.payment.declines).toBe(1);
    expect(bookings[0]?.payment.attempts.filter((attempt) => attempt.operation === "authorize")).toHaveLength(2);
    expect(errors).toEqual([]);
  } finally {
    await cancelBookingsOf(holdId);
  }
});

test("WeChat Pay: the QR code loads again after a failed download, and the page sees the payment made on a phone", async ({
  page,
  browser,
}, testInfo) => {
  const errors = await watchForErrors(page, { allowNetworkErrors: true });
  const holdId = await holdAnyRoom(page.request, lane("walletApprove"), runIndex("en", testInfo), "en");
  try {
    await page.goto(`/en/book/${holdId}`);
    await fillGuest(page, "en");
    await chooseMethod(page, "wechat_pay");
    // The QR library is a chunk of its own, fetched when the code shows: its download fails.
    await page.route("**/_next/static/chunks/**", (route) => route.abort("failed"));
    await pay(page, testInfo);
    const qr = page.getByTestId("screen-qr");
    await expect(qr.getByTestId("qr-failed")).toContainText(text("en", "booking", "screens.qr.loadFailed"));
    await page.unroute("**/_next/static/chunks/**");
    await qr.getByRole("button", { name: text("en", "booking", "screens.tryAgain") }).click();
    await expect(qr.getByRole("img", { name: /WeChat Pay/ })).toBeVisible();

    // A re-check that brings the same code again leaves focus where the guest put it.
    const open = qr.getByRole("link", { name: text("en", "booking", "screens.qr.open") });
    await open.focus();
    await page.waitForResponse((response) => isRetry(new URL(response.url())));
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await expect(open).toBeFocused();

    // The guest scans with a phone: another browser pays, and this page learns it from its re-checks.
    const href = await open.getAttribute("href");
    expect(new URL(href ?? "").origin).toBe(new URL(page.url()).origin);
    const phone = await browser.newContext();
    try {
      const phonePage = await phone.newPage();
      await phonePage.goto(href ?? "");
      // The phone's return page hands the provider's answer over; keep the phone open until it has.
      const handedOver = phonePage.waitForResponse(
        (response) => response.request().method() === "POST" && /\/bookings\/[^/]+\/payment/.test(response.url()),
      );
      await decideAtProvider(phonePage, "approve");
      expect((await handedOver).ok()).toBe(true);
    } finally {
      await phone.close();
    }
    await expectConfirmation(page, "en");

    const [booking, ...more] = await bookingsOfHold(holdId);
    expect(more).toEqual([]);
    expect(booking?.status).toBe("confirmed");
    expect(booking?.payment.method).toBe("wechat_pay");
    expect(errors).toEqual([]);
  } finally {
    await cancelBookingsOf(holdId);
  }
});

test("a payment-method issue from the server takes focus to the payment step", async ({ page }, testInfo) => {
  const holdId = await holdAnyRoom(page.request, lane("expiry"), runIndex("en", testInfo), "en");
  await page.goto(`/en/book/${holdId}`);
  await page.route(isPlace, (route) =>
    route.fulfill({
      status: 400,
      json: {
        error: {
          code: "VALIDATION_FAILED",
          message: "Invalid input",
          details: { issues: [{ path: "payment.method", code: "VALIDATION_FAILED" }] },
        },
      },
    }),
  );
  await fillGuest(page, "en");
  await chooseMethod(page, "card");
  await pay(page, testInfo);
  await expect(page.locator("#payment-heading")).toBeFocused();
  await expect(page.getByText(text("en", "booking", "fields.errors.general"))).toBeVisible();
});

test("the force switch outlasts a form the server refused, and applies to the payment", async ({ page }, testInfo) => {
  const holdId = await holdAnyRoom(page.request, lane("decline"), runIndex("en", testInfo), "en");
  await page.goto(`/en/book/${holdId}?mockPayment=decline:expired_card`);
  await page.route(
    isPlace,
    (route) =>
      route.fulfill({
        status: 400,
        json: {
          error: {
            code: "VALIDATION_FAILED",
            message: "Invalid input",
            details: { issues: [{ path: "guest.email", code: "EMAIL_INVALID" }] },
          },
        },
      }),
    { times: 1 },
  );
  await fillGuest(page, "en");
  await chooseMethod(page, "card");
  await pay(page, testInfo);
  await expect(page.locator("#guest-email")).toBeFocused();
  await pay(page, testInfo);
  await expect(page.getByTestId("screen-declined")).toContainText(
    text("en", "booking", "screens.declineReasons.expired_card"),
  );
});

test("the wallet return page opened again keeps the stay in Search again", async ({ page }, testInfo) => {
  const errors = await watchForErrors(page);
  const holdId = await holdAnyRoom(page.request, lane("walletCancel"), runIndex("en", testInfo), "en");
  await page.goto(`/en/book/${holdId}?mockPayment=fatal`);
  await fillGuest(page, "en");
  await chooseMethod(page, "card");
  await pay(page, testInfo);
  await expect(page.getByTestId("screen-failed")).toBeVisible();

  const [booking] = await bookingsOfHold(holdId);
  expect(booking?.status).toBe("cancelled");
  await page.goto(`/en/book/return/${booking?.id}`);
  const failed = page.getByTestId("screen-failed");
  await expect(failed.getByRole("link", { name: text("en", "booking", "screens.searchAgain") })).toHaveAttribute(
    "href",
    `/en/search?checkIn=${booking?.stay.checkIn}&checkOut=${booking?.stay.checkOut}&guests=2&rooms=1`,
  );
  expect(errors).toEqual([]);
});
