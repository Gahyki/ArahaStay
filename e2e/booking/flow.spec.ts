import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import type { IsoDate, Stay } from "@gahyki/thehotel";
import { freeCancellationDeadline } from "@gahyki/thehotel/cancellation";
import { formatDate } from "@gahyki/thehotel/client";
import { addDays, instantToLocal } from "@gahyki/thehotel/dates";
import type { APIResponse, Page, TestInfo } from "@playwright/test";
import { SITE_TIME_ZONE } from "../../src/i18n/hotel";
import { formatZonedDateTime, zoneLabel } from "../../src/lib/hotel-time";
import { guests, holdAnyRoom, placeBooking } from "../support/api";
import { bookingsOfHold, cancelBookingsOf, holdOf } from "../support/db";
import { watchForErrors } from "../support/errors";
import { waitForEmail } from "../support/mail";
import { text } from "../support/messages";
import { LOCALES, type Locale, openStay, plan } from "../support/plan";
import { expect, test } from "../support/test";
import { chooseMethod, expectConfirmation, fillGuest, guestName, lane, pay, runIndex } from "./helpers";

/**
 * The review's and the confirmation's free-cancellation line: while it is ahead, the last free day (the deadline is
 * 00:00 in Japan on the 14th day before check-in, so the day before it); else when it ended.
 */
async function expectFreeCancellation(page: Page, holdId: string, locale: Locale, state: "until" | "ended") {
  const deadline = freeCancellationDeadline((await holdOf(holdId)).policy);
  if (!deadline) throw new Error("this rate has no free window");
  const line = page.getByTestId("free-until");
  if (state === "ended") {
    const when = formatZonedDateTime(deadline, SITE_TIME_ZONE, locale);
    await expect(line).toHaveText(text(locale, "booking", "review.freeEnded", { deadline: when }));
    return;
  }
  const local = instantToLocal(deadline, SITE_TIME_ZONE);
  expect(local.time).toBe("00:00");
  const date = formatDate(addDays(local.date, -1), locale);
  await expect(line).toHaveText(
    text(locale, "booking", "review.freeThrough", { date, zone: zoneLabel(SITE_TIME_ZONE, locale) }),
  );
}

for (const locale of LOCALES) {
  test.describe(locale, () => {
    test("the three steps end on a confirmation in this language, which another browser cannot open", async ({
      page,
      browser,
      baseURL,
    }, testInfo) => {
      const errors = await watchForErrors(page);
      const holdId = await holdAnyRoom(
        page.request,
        lane("flow", runIndex(locale, testInfo)),
        runIndex(locale, testInfo),
        locale,
      );
      await page.goto(`/${locale}/book/${holdId}`);

      await expect(page.getByRole("navigation", { name: text(locale, "booking", "steps.label") })).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(text(locale, "booking", "page.title"));
      await expect(page.getByTestId("hold-countdown")).toBeVisible();
      // TheHotel's policy text names the building's zone by the site's label for it.
      await expect(page.getByTestId("policy-text")).toContainText(zoneLabel(SITE_TIME_ZONE, locale));
      // This server writes emails to a mailbox, so the form may promise one.
      await expect(page.locator("#guest-email-hint")).toHaveText(text(locale, "booking", "fields.emailHint"));
      const total = (await page.getByTestId("review-total").innerText()).split("\n")[0] ?? "";
      expect(total).toMatch(/\d,\d{3}/);

      await fillGuest(page, locale);
      await chooseMethod(page, "card");
      await pay(page, testInfo);
      const bookingId = await expectConfirmation(page, locale);
      await expect(
        page.getByText(text(locale, "booking", "confirmation.thanks", { name: guestName(locale) })),
      ).toBeVisible();
      await expect(page.getByTestId("confirmation-total")).toContainText(total);
      await expect(page.getByTestId("confirmation-policy")).toHaveAttribute("lang", locale);

      const [booking] = await bookingsOfHold(holdId);
      expect(booking?.id).toBe(bookingId);
      expect(booking?.status).toBe("confirmed");
      expect(booking?.locale).toBe(locale);
      await expect(page.getByTestId("confirmation-policy")).toHaveText(booking?.policy.text ?? "");

      // Another browser has no hold cookie: it gets the "check your email" page, never the booking.
      const other = await browser.newContext();
      const stranger = await other.newPage();
      await stranger.goto(`/${locale}/book/confirmation/${bookingId}`);
      await expect(stranger.getByTestId("check-email")).toBeVisible();
      await expect(stranger.getByText(booking?.reference ?? "-")).toHaveCount(0);
      await stranger.goto(`/${locale}/book/${holdId}`);
      await expect(stranger.getByTestId("screen-used")).toContainText(text(locale, "booking", "screens.used.body"));
      // Nor does the booking API: TheHotel refuses its re-check and its replay as if neither existed (guestAccess).
      const recheck = await other.request.post(`/api/hotel/bookings/${bookingId}/payment`, { data: {} });
      const replay = await other.request.post("/api/hotel/bookings", {
        data: { holdId, guest: guests.en, payment: { method: "card", token: "tok_mock_e2e" }, acceptTerms: true },
      });
      const expectRefused = async (answer: APIResponse, code: string, label: string) => {
        expect([answer.status(), (await answer.json()).error?.code], label).toEqual([404, code]);
      };
      await expectRefused(recheck, "BOOKING_NOT_FOUND", "re-check");
      await expectRefused(replay, "HOLD_NOT_FOUND", "replay");
      // A wallet's return comes in from any browser, without the guest's names, the reference or the hold's id (which
      // a stranger could put in a cookie of its own).
      const secrets = [booking?.reference ?? "-", guestName(locale)];
      const expectRedacted = async (answer: APIResponse, label: string) => {
        expect(answer.status(), label).toBe(200);
        const { data } = await answer.json();
        expect(data, label).toMatchObject({ outcome: "confirmed", booking: { id: bookingId } });
        for (const field of ["guest", "reference", "holdId"]) expect(data.booking, label).not.toHaveProperty(field);
        for (const secret of [...secrets, holdId]) expect(JSON.stringify(data), label).not.toContain(secret);
      };
      const walletReturn = { data: { providerReturn: { redirect_status: "succeeded" } } };
      await expectRedacted(
        await other.request.post(`/api/hotel/bookings/${bookingId}/payment`, walletReturn),
        "wallet return",
      );

      // The cookie holds hold ids the server signed: one a stranger writes, bare or with a made-up tag, opens nothing.
      const madeUp = createHmac("sha256", "a guess").update(holdId).digest("base64url");
      for (const forged of [holdId, `${holdId}~${madeUp}`]) {
        await other.clearCookies();
        await other.addCookies([{ name: "arahastay_holds", value: forged, url: baseURL ?? "" }]);
        await expectRefused(
          await other.request.post(`/api/hotel/bookings/${bookingId}/payment`, { data: {} }),
          "BOOKING_NOT_FOUND",
          `forged ${forged}`,
        );
        await expectRedacted(
          await other.request.post(`/api/hotel/bookings/${bookingId}/payment`, walletReturn),
          `forged ${forged}`,
        );
        await stranger.goto(`/${locale}/book/confirmation/${bookingId}`);
        await expect(stranger.getByTestId("check-email")).toBeVisible();
        await expect(stranger.getByText(booking?.reference ?? "-")).toHaveCount(0);
        const opened = await other.request.get(`/${locale}/book/${holdId}`, { maxRedirects: 0 });
        expect(opened.status(), `forged ${forged}`).toBe(200);
        for (const secret of secrets) expect(await opened.text()).not.toContain(secret);
        await stranger.goto(`/${locale}/book/${holdId}`);
        await expect(stranger.getByTestId("screen-used")).toBeVisible();
      }
      await other.close();
      // The browser that booked still gets both.
      const own = await page.request.post(`/api/hotel/bookings/${bookingId}/payment`, { data: {} });
      expect((await own.json()).data.booking.reference).toBe(booking?.reference);
      expect(errors).toEqual([]);
    });
  });
}

// Tonight and the leap stay have only the building's units (four tonight; three across 29 February, whose top tier
// the seed books), so each project books them once, in a language of its own, and gives the room back.
const ownLocale = (testInfo: TestInfo, desktop: Locale, mobile: Locale) =>
  testInfo.project.name === "mobile" ? mobile : desktop;

test("same-day booking: tonight, from 15:00 in Japan, past the free cancellation window", async ({
  page,
}, testInfo) => {
  const locale = ownLocale(testInfo, "ja", "ko");
  const errors = await watchForErrors(page);
  const tonight: Stay = { checkIn: plan.today, checkOut: addDays(plan.today, 1) };
  const holdId = await holdAnyRoom(page.request, tonight, runIndex(locale, testInfo), locale);
  try {
    await page.goto(`/${locale}/book/${holdId}`);
    await expect(page.getByTestId("review-checkIn")).toContainText(formatDate(plan.today, locale));
    // The free window ends on the 14th day before check-in: tonight it has long ended.
    await expectFreeCancellation(page, holdId, locale, "ended");
    await expect(page.getByTestId("summary-cancellation")).toHaveText(
      text(locale, "booking", "summary.cancellationFee"),
    );
    await fillGuest(page, locale);
    await chooseMethod(page, "card");
    await pay(page, testInfo);
    const bookingId = await expectConfirmation(page, locale);
    await expect(page.getByTestId("confirmation")).toContainText(formatDate(plan.today, locale));
    // The policy as accepted opens with a deadline already past, so the confirmation and the email say so first.
    await expectFreeCancellation(page, holdId, locale, "ended");
    const deadline = freeCancellationDeadline((await holdOf(holdId)).policy) ?? new Date(Number.NaN);
    const freeEnded: string = JSON.parse(readFileSync(`messages/${locale}/email.json`, "utf8")).policy.freeEnded;
    const email = await waitForEmail({ bookingId, kind: "booking_confirmation" });
    expect(email.text).toContain(
      freeEnded.replace("{deadline}", formatZonedDateTime(deadline, SITE_TIME_ZONE, locale)),
    );
    expect(errors).toEqual([]);
  } finally {
    await cancelBookingsOf(holdId);
  }
});

test("the leap stay, 27 February to 1 March across the 29th: three nights", async ({ page }, testInfo) => {
  const locale = ownLocale(testInfo, "zh-CN", "en");
  const leap = plan.leapDay as IsoDate;
  // Its free cancellation must still be open: until the 14th day before check-in.
  test.skip(!plan.leapDay || addDays(leap, -17) < plan.today, "needs a leap day more than 17 days ahead");
  const errors = await watchForErrors(page);
  expect(plan.leapStay).toEqual({ checkIn: addDays(leap, -2), checkOut: addDays(leap, 1) });
  const stay = plan.leapStay as Stay;
  const holdId = await holdAnyRoom(page.request, stay, runIndex(locale, testInfo), locale);
  try {
    await page.goto(`/${locale}/book/${holdId}`);
    await expect(page.getByTestId("review-checkIn")).toContainText(formatDate(stay.checkIn, locale));
    await expect(page.getByTestId("review-checkOut")).toContainText(formatDate(stay.checkOut, locale));
    await expectFreeCancellation(page, holdId, locale, "until");
    await expect(page.getByTestId("summary-cancellation")).toHaveText(text(locale, "booking", "summary.refundable"));
    await fillGuest(page, locale);
    await chooseMethod(page, "card");
    await pay(page, testInfo);
    await expectConfirmation(page, locale);
    await expectFreeCancellation(page, holdId, locale, "until");
    const [booking] = await bookingsOfHold(holdId);
    expect(booking?.nights).toBe(3);
    expect(booking?.quote.lines.filter((line) => line.kind === "room_night").map((line) => line.date)).toEqual([
      addDays(leap, -2),
      addDays(leap, -1),
      leap,
    ]);
    expect(errors).toEqual([]);
  } finally {
    await cancelBookingsOf(holdId);
  }
});

test("a pending booking's page and answers name no guest to a browser without its hold", async ({
  request,
  browser,
}, testInfo) => {
  const holdId = await holdAnyRoom(request, openStay("payments", 7, testInfo), 0, "ja");
  try {
    const placed = await placeBooking(request, { holdId, locale: "ja", method: "alipay" });
    expect(placed.outcome).toBe("action_required");
    const other = await browser.newContext();
    try {
      const page = await other.request.get(`/ja/book/${holdId}?booking=${placed.booking.id}`);
      const answer = await other.request.post(`/api/hotel/bookings/${placed.booking.id}/payment`, { data: {} });
      const returned = await other.request.post(`/api/hotel/bookings/${placed.booking.id}/payment`, {
        data: { providerReturn: { out_trade_no: "not-this-session" } },
      });
      expect([answer.status(), returned.status()]).toEqual([404, 200]);
      for (const body of [await page.text(), await answer.text(), await returned.text()]) {
        for (const secret of ["美咲", "佐藤", "Misaki", "Sato", placed.booking.reference])
          expect(body).not.toContain(secret);
      }
      // The page offers it no payment step: TheHotel would refuse its payment.
      const stranger = await other.newPage();
      await stranger.goto(`/ja/book/${holdId}?booking=${placed.booking.id}`);
      await expect(stranger.getByTestId("screen-expired")).toBeVisible();
      await expect(stranger.getByTestId("pay-step")).toHaveCount(0);
    } finally {
      await other.close();
    }
  } finally {
    await cancelBookingsOf(holdId);
  }
});
