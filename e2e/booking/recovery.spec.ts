import { holdAnyRoom } from "../support/api";
import { bookingsOfHold, cancelBookingsOf, holdOf } from "../support/db";
import { watchForErrors } from "../support/errors";
import { text } from "../support/messages";
import { openStay } from "../support/plan";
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

test("Change room in a second tab opens the confirmation once the first tab has booked the hold", async ({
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
    const bookingId = await expectConfirmation(page, "en");

    // TheHotel refuses to release a booked hold (409). The page then reads where the hold stands: this browser
    // booked it, so it shows that booking's confirmation.
    await second.getByRole("button", { name: changeRoom }).click();
    await second.waitForURL(`/en/book/confirmation/${bookingId}`);
    await expect(second.getByTestId("booking-reference")).toBeVisible();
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

    // The retry never reaches the server. Check again sends that same request, so it pays with Kakao Pay as the
    // guest chose (a bare re-check would only read the decline again).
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
      const toConfirmation: string[] = [];
      phonePage.on("request", (request) => {
        if (new URL(request.url()).pathname.includes("/book/confirmation/")) toConfirmation.push(request.url());
      });
      await phonePage.goto(href ?? "");
      // The phone's first hand-over meets an attempt still in flight. It has no hold cookie, so its re-check must
      // hand the provider's answer over again: a bare re-check would be refused as a booking it does not hold.
      const bookingId = new URL(href ?? "").searchParams.get("booking");
      await phonePage.route(
        isRetry,
        (route) =>
          route.fulfill({
            status: 409,
            json: { error: { code: "PAYMENT_IN_PROGRESS", message: "In progress", details: { bookingId } } },
          }),
        { times: 1 },
      );
      const firstHandOver = phonePage.waitForRequest((request) => isRetry(new URL(request.url())));
      const handedOver = phonePage.waitForResponse((response) => isRetry(new URL(response.url())) && response.ok());
      await decideAtProvider(phonePage, "approve");
      await expect(phonePage.getByTestId("screen-in_progress")).toBeVisible();
      const [first, again] = [(await firstHandOver).postDataJSON(), (await handedOver).request().postDataJSON()];
      expect(again).toEqual(first);
      expect(Object.keys(again.providerReturn).length).toBeGreaterThan(0);
      // The phone has no hold cookie, so it stays here and says the booking is confirmed.
      const done = phonePage.getByTestId("screen-confirmed");
      await expect(done).toContainText(text("en", "booking", "screens.confirmedElsewhere.title"));
      // A move to the confirmation page would be a soft navigation that lands after the notice: give it time.
      await expect(phonePage.waitForURL(/\/book\/confirmation\//, { timeout: 3_000 })).rejects.toThrow();
      expect(toConfirmation).toEqual([]);
      expect(new URL(phonePage.url()).pathname).toBe(`/en/book/return/${bookingId}`);
      await expect(done).toContainText(text("en", "booking", "screens.confirmedElsewhere.title"));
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

test("WeChat Pay: a payment cancelled on the phone shows here as declined, and another method pays", async ({
  page,
  browser,
  isMobile,
}, testInfo) => {
  const errors = await watchForErrors(page);
  const holdId = await holdAnyRoom(page.request, openStay("payments", 2, testInfo), 0, "en");
  try {
    await page.goto(`/en/book/${holdId}`);
    await fillGuest(page, "en");
    await chooseMethod(page, "wechat_pay");
    await pay(page, testInfo);
    const href = await page
      .getByTestId("screen-qr")
      .getByRole("link", { name: text("en", "booking", "screens.qr.open") })
      .getAttribute("href");
    // A phone cannot scan its own screen: its bar leads to the payment page.
    if (isMobile) await expect(page.getByTestId("bar-open-payment")).toHaveAttribute("href", href ?? "");

    const phone = await browser.newContext();
    try {
      const phonePage = await phone.newPage();
      await phonePage.goto(href ?? "");
      const handedOver = phonePage.waitForResponse(
        (response) => response.request().method() === "POST" && /\/bookings\/[^/]+\/payment/.test(response.url()),
      );
      await decideAtProvider(phonePage, "cancel");
      expect((await handedOver).ok()).toBe(true);
      // The phone has no hold cookie: TheHotel takes only the return from it, so it points back to the booking page.
      const declinedHere = phonePage.getByTestId("screen-declined");
      await expect(declinedHere).toContainText(text("en", "booking", "screens.declined.elsewhere"));
      await expect(phonePage.locator('input[name="payment-method"]')).toHaveCount(0);
    } finally {
      await phone.close();
    }

    // This page's re-checks read the decline; they never start a new attempt, so the guest can choose again.
    const declined = page.getByTestId("screen-declined");
    await expect(declined).toContainText(text("en", "booking", "screens.declineReasons.wallet_cancelled"));
    await expect(page.locator('input[name="payment-method"][value="card"]')).toBeEnabled();
    const [cancelled] = await bookingsOfHold(holdId);
    const authorizes = (booking: typeof cancelled) =>
      booking?.payment.attempts.filter((attempt) => attempt.operation === "authorize").map((attempt) => attempt.status);
    expect(authorizes(cancelled)).toEqual(["declined"]);

    await chooseMethod(page, "card");
    await pay(page, testInfo);
    await expectConfirmation(page, "en");
    const [booking] = await bookingsOfHold(holdId);
    expect([booking?.status, booking?.payment.method]).toEqual(["confirmed", "card"]);
    expect(authorizes(booking)).toEqual(["declined", "succeeded"]);
    expect(errors).toEqual([]);
  } finally {
    await cancelBookingsOf(holdId);
  }
});

test("switching language keeps what the guest typed, in this tab only", async ({ page, isMobile }, testInfo) => {
  const errors = await watchForErrors(page);
  // A night no other test holds rooms on.
  const holdId = await holdAnyRoom(page.request, openStay("payments", 3, testInfo), 0, "en");
  try {
    await page.goto(`/en/book/${holdId}`);
    await fillGuest(page, "ko");
    const bar = isMobile ? page.locator('[data-bottom-bar="page"]') : page.locator("header");
    await bar.getByRole("button", { name: /English/ }).click();
    await page.getByRole("link", { name: "한국어" }).click();
    await page.waitForURL(`/ko/book/${holdId}`);
    await expect(page.locator("html")).toHaveAttribute("lang", "ko");
    await expect(page.locator("#guest-givenName")).toHaveValue("민준");
    await expect(page.locator("#guest-familyName")).toHaveValue("김");
    await expect(page.locator("#guest-email")).toHaveValue("guest+ko@example.com");
    await expect(page.locator("#guest-phone")).toHaveValue("010-1234-5678");
    // Consent is asked again.
    await expect(page.locator("#guest-acceptTerms")).not.toBeChecked();
    // Another tab of the same browser starts empty.
    const other = await page.context().newPage();
    await other.goto(`/ko/book/${holdId}`);
    await expect(other.locator("#guest-givenName")).toHaveValue("");
    await other.close();
    expect(errors).toEqual([]);
  } finally {
    await page.request.delete(`/api/hotel/holds/${holdId}`);
  }
});

test("a payment-method issue from the server takes focus to the payment step", async ({ page }, testInfo) => {
  const holdId = await holdAnyRoom(page.request, lane("expiry"), runIndex("en", testInfo), "en");
  try {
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
  } finally {
    await page.request.delete(`/api/hotel/holds/${holdId}`);
  }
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
