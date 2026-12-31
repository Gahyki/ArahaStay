import type { IsoDate } from "@gahyki/thehotel";
import { formatDate } from "@gahyki/thehotel/client";
import { addDays, todayInZone } from "@gahyki/thehotel/dates";
import type { APIRequestContext } from "@playwright/test";
import { SITE_TIME_ZONE } from "../../src/i18n/hotel";
import { holdRoom, placeBooking } from "../support/api";
import { bookingOf, cancelBookingsOf, setPaidAmount } from "../support/db";
import { watchForErrors } from "../support/errors";
import { waitForEmail } from "../support/mail";
import { text } from "../support/messages";
import { openStay, topTierName, yen } from "../support/plan";
import { adminBaseURL } from "../support/servers";
import { expect, test } from "../support/test";

test.use({ baseURL: adminBaseURL });

type SeededBooking = { id: string; propertyId: string; checkIn: string };

/** A seeded booking by reference, so the test works on whichever day the database was seeded. */
async function seeded(request: APIRequestContext, reference: string): Promise<SeededBooking> {
  const response = await request.get(`/api/hotel/admin/bookings?search=${reference}`);
  expect(response.ok()).toBe(true);
  const { data } = (await response.json()) as { data: { items: SeededBooking[] } };
  const [booking] = data.items;
  if (!booking) throw new Error(`${reference} is not in the database; run npm run seed`);
  return booking;
}

test("lists the seeded bookings and filters them", async ({ page, request, isMobile }) => {
  const errors = await watchForErrors(page);
  // The seed's first four bookings, arriving on its first two busy days (they fill every unit on the second), which
  // no test changes.
  const first = await seeded(request, "SEED000001");
  const query = new URLSearchParams({
    property: first.propertyId,
    from: first.checkIn,
    to: addDays(first.checkIn as IsoDate, 2),
  });
  await page.goto(`/en/admin?${query}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bookings");
  for (const n of [1, 2, 3, 4]) {
    await expect(page.getByRole("link", { name: new RegExp(`SEED00000${n}`) }).filter({ visible: true })).toBeVisible();
  }
  // A phone card is one link; its text (reference, status, guest, room, stay, total) is what screen readers read.
  if (isMobile) {
    const card = page.getByRole("link", { name: /SEED000001/ }).filter({ visible: true });
    await expect(card).toHaveAccessibleName(new RegExp(`SEED000001.*Confirmed.*${topTierName("en")}`));
  }
  await page.goto("/ja/admin");
  await page.getByLabel("予約番号またはメールアドレス").fill("seed000003");
  await page.getByRole("button", { name: "表示する" }).click();
  await expect(page).toHaveURL(/q=seed000003/);
  // A plain GET form: until the new page's stylesheet has loaded, its phone cards and its table both show.
  await page.waitForLoadState("load");
  await expect(page.getByRole("link", { name: /SEED000003/ }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /SEED000004/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("names a Han, kana or Hangul guest family name first, as the booking list does", async ({ page, request }) => {
  // SEED000001: 林 怡君 (Yijun Lin).
  const { id } = await seeded(request, "SEED000001");
  await page.goto(`/en/admin/bookings/${id}`);
  const fact = (label: RegExp) => page.locator("dl > div").filter({ has: page.locator("dt", { hasText: label }) });
  await expect(fact(/^Name$/)).toContainText("林 怡君");
  await expect(fact(/^Name in Latin letters$/)).toContainText("Yijun Lin");
});

test("labels the consumption tax as included in the price, as the building's prices include it", async ({
  page,
  request,
}) => {
  const { id } = await seeded(request, "SEED000001");
  const fact = (label: RegExp) => page.locator("dl > div").filter({ has: page.locator("dt", { hasText: label }) });
  await page.goto(`/en/admin/bookings/${id}`);
  await expect(fact(/^Consumption tax included$/)).toContainText("¥");
  await expect(fact(/^Consumption tax$/)).toHaveCount(0);
  await page.goto(`/ja/admin/bookings/${id}`);
  await expect(fact(/^うち消費税$/)).toContainText("￥");
});

test("promises no cancellation email for a booking that was never confirmed", async ({ page, request }, testInfo) => {
  const { holdId } = await holdRoom(request, { stay: openStay("admin", 0, testInfo) });
  const open = await placeBooking(request, { holdId, locale: "ja", method: "kakao_pay" });
  expect(open.outcome).toBe("action_required");
  await page.goto(`/en/admin/bookings/${open.booking.id}/cancel`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Cancel booking ${open.booking.reference}`);
  await expect(
    page.getByText(
      "The guest gets no cancellation email: the booking was never confirmed, or their details were erased.",
    ),
  ).toBeVisible();
  await expect(page.getByText(/The guest gets a cancellation email/)).toHaveCount(0);
});

test("flags a booking whose money is out of step with Check payment", async ({ page, request, isMobile }, testInfo) => {
  const { holdId, total } = await holdRoom(request, { stay: openStay("admin", 4, testInfo) });
  const booked = await placeBooking(request, { holdId, locale: "en", method: "card" });
  expect(booked.outcome).toBe("confirmed");
  const { id, reference } = booked.booking;
  try {
    await expect.poll(async () => (await bookingOf(id)).payment.paidAmount).toBe(total);
    const entry = isMobile
      ? page.getByRole("link", { name: new RegExp(reference) }).filter({ visible: true })
      : page.locator("tr").filter({ hasText: reference });
    await page.goto(`/en/admin?q=${reference}`);
    await expect(entry).toContainText("Confirmed");
    await expect(entry).not.toContainText("Check payment");
    // Confirmed with nothing paid and nothing left to settle it: TheHotel sets paymentAttention.
    await setPaidAmount(id, 0);
    await page.reload();
    await expect(entry).toContainText("Check payment");
  } finally {
    await setPaidAmount(id, total);
    await cancelBookingsOf(holdId);
  }
});

test("cancels a booking with the fee and refund preview; the guest gets the email in their language", async ({
  page,
  request,
}, testInfo) => {
  const errors = await watchForErrors(page);
  const stay = openStay("admin", 5, testInfo);
  const { holdId, total } = await holdRoom(request, { stay });
  const booked = await placeBooking(request, { holdId, locale: "ko", method: "card" });
  expect(booked.outcome).toBe("confirmed");
  const { id, reference } = booked.booking;

  await page.goto(`/en/admin/bookings/${id}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Booking ${reference}`);
  await expect(page.getByText("Korean").first()).toBeVisible();
  // Months before arrival: TheHotel would refuse check-in and no-show, so staff see when they open instead.
  await expect(page.getByRole("button", { name: "Check in" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Mark as a no-show" })).toHaveCount(0);
  await expect(page.getByText(`Check-in opens on ${formatDate(stay.checkIn, "en")}.`)).toBeVisible();
  const dayAfter = formatDate(addDays(stay.checkIn, 1), "en");
  await expect(page.getByText(`A no-show can be marked from ${dayAfter}.`)).toBeVisible();
  await page.goto(`/en/admin/bookings/${id}?error=paymentBusy`);
  await expect(page.locator("main").getByRole("alert")).toHaveText(
    "A payment for this booking is still being processed. Try again in a minute.",
  );
  await page.getByRole("link", { name: "Cancel booking" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Cancel booking ${reference}`);
  const preview = page.locator("section").filter({ hasText: "If you cancel now" });
  const row = (label: string) => preview.locator("dl > div").filter({ has: page.locator("dt", { hasText: label }) });
  await expect(preview).toContainText("Free cancellation");
  await expect(preview).toContainText(/\d+ hours before check-in \(JST\)/);
  await expect(row("Paid so far")).toContainText(yen(total, "en"));
  await expect(row("Cancellation fee")).toContainText(yen(0, "en"));
  await expect(row("Refund to the guest")).toContainText(yen(total, "en"));
  await expect(page.getByText("The guest gets a cancellation email in Korean.")).toBeVisible();
  // As if a policy window had passed since the page opened: the action cancels only at the amounts shown.
  await page.locator('input[name="fee"]').evaluate((input: HTMLInputElement) => {
    input.value = "1";
  });
  await page.getByRole("button", { name: "Cancel this booking" }).click();
  await expect(page).toHaveURL(new RegExp(`/en/admin/bookings/${id}/cancel\\?changed=1`));
  await expect(page.locator("main").getByRole("alert")).toHaveText(
    "The fee changed while this page was open. Check the new amounts, then confirm again.",
  );
  const unchanged = await request.get(`/api/hotel/admin/bookings/${id}`);
  expect((await unchanged.json()).data.status).toBe("confirmed");
  await page.getByLabel("Note for the record (optional)").fill("Guest asked by phone");
  await page.getByRole("button", { name: "Cancel this booking" }).click();

  await expect(page).toHaveURL(new RegExp(`/en/admin/bookings/${id}\\?done=cancelled`));
  await expect(page.getByRole("status")).toHaveText("The booking is cancelled. The guest gets a cancellation email.");
  await expect(page.getByText("Guest asked by phone")).toBeVisible();
  await expect(page.locator("main")).toContainText("Refund #1 · Card");

  const email = await waitForEmail({ bookingId: id, kind: "booking_cancellation" });
  expect(email.locale).toBe("ko");
  expect(email.subject).toBe(`[Araha Stay] 예약이 취소되었습니다 (예약 번호: ${reference})`);
  expect(email.text).toContain(`환불 금액: ${yen(total, "ko")}`);

  // The guest's browser (its hold cookie is in `request`) opening the booking again: it was made, then cancelled,
  // so the confirmation page says so, never "couldn't be completed".
  for (const path of [`/ko/book/${holdId}`, `/ko/book/return/${id}`]) {
    const reopened = await request.get(path, { maxRedirects: 0 });
    expect(reopened.status(), path).toBe(307);
    expect(new URL(reopened.headers().location ?? "", adminBaseURL).pathname).toBe(`/ko/book/confirmation/${id}`);
  }
  const confirmation = await (await request.get(`/ko/book/confirmation/${id}`)).text();
  expect(confirmation).toContain(text("ko", "booking", "confirmation.cancelledTitle"));
  expect(confirmation).not.toContain(text("ko", "booking", "screens.failed.title"));
  expect(errors).toEqual([]);
});

test("checks a same-day guest in and out", async ({ page, request }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "one same-day booking per run is enough");
  // Today in Asia/Tokyo as the server sees it, whichever day the database was seeded.
  const today = todayInZone(new Date(), SITE_TIME_ZONE);
  const tonight = { checkIn: today, checkOut: addDays(today, 1) };
  const { holdId } = await holdRoom(request, { stay: tonight, code: "family-suite" });
  const booked = await placeBooking(request, { holdId, locale: "zh-CN", method: "alipay", force: "success" });
  expect(booked.outcome).toBe("confirmed");

  await page.goto(`/zh-CN/admin/bookings/${booked.booking.id}`);
  await expect(page.getByRole("button", { name: "记为未到店" })).toHaveCount(0);
  await expect(page.getByText(`${formatDate(addDays(today, 1), "zh-CN")}起可记为未到店。`)).toBeVisible();
  await page.getByRole("button", { name: "办理入住" }).click();
  await expect(page.getByRole("status")).toHaveText("已办理入住。");
  await expect(page.locator("main")).toContainText("已入住");
  await page.getByRole("button", { name: "办理退房" }).click();
  await expect(page.getByRole("status")).toHaveText("已办理退房。");
  await expect(page.getByText("当前状态下无法更改。")).toBeVisible();
});
