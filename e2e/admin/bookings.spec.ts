import { addDays } from "@gahyki/thehotel/dates";
import { type APIRequestContext, expect, test } from "@playwright/test";
import { formatYen } from "../../src/lib/price";
import { holdRoom, placeBooking } from "../support/api";
import { watchForErrors } from "../support/errors";
import { waitForEmail } from "../support/mail";
import { openStay, plan, SLUGS } from "../support/plan";
import { adminBaseURL } from "../support/servers";

test.use({ baseURL: adminBaseURL });

async function propertyId(request: APIRequestContext, slug: string): Promise<string> {
  const response = await request.get("/api/hotel/admin/properties");
  expect(response.ok()).toBe(true);
  const { data } = (await response.json()) as { data: Array<{ id: string; slug: string }> };
  return data.find((property) => property.slug === slug)?.id ?? "";
}

test("lists the seeded bookings and filters them", async ({ page, request }) => {
  const errors = await watchForErrors(page);
  // Tonight's American Village guests: the seed's first five bookings, which no test changes.
  const id = await propertyId(request, SLUGS.americanVillage);
  const query = new URLSearchParams({ property: id, from: plan.today, to: addDays(plan.today, 1) });
  await page.goto(`/en/admin?${query}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bookings");
  for (const n of [1, 2, 3, 4, 5]) {
    await expect(page.getByRole("link", { name: `Open booking SEED00000${n}` }).first()).toBeVisible();
  }
  await page.goto("/ja/admin");
  await page.getByLabel("予約番号またはメールアドレス").fill("seed000003");
  await page.getByRole("button", { name: "表示する" }).click();
  await expect(page).toHaveURL(/q=seed000003/);
  await expect(page.getByRole("link", { name: /SEED000003/ }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /SEED000004/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("cancels a booking with the fee and refund preview; the guest gets the email in their language", async ({
  page,
  request,
}, testInfo) => {
  const errors = await watchForErrors(page);
  const { holdId, totalYen } = await holdRoom(request, {
    slug: SLUGS.arahaBeach,
    stay: openStay("admin", 0, testInfo),
  });
  const booked = await placeBooking(request, { holdId, locale: "ko", method: "card" });
  expect(booked.outcome).toBe("confirmed");
  const { id, reference } = booked.booking;

  await page.goto(`/en/admin/bookings/${id}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Booking ${reference}`);
  await expect(page.getByText("Korean").first()).toBeVisible();
  await page.getByRole("link", { name: "Cancel booking" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Cancel booking ${reference}`);
  const preview = page.locator("section").filter({ hasText: "If you cancel now" });
  const row = (label: string) => preview.locator("dl > div").filter({ has: page.locator("dt", { hasText: label }) });
  await expect(preview).toContainText("Free cancellation");
  await expect(preview).toContainText(/\d+ hours before check-in \(JST\)/);
  await expect(row("Paid so far")).toContainText(formatYen(totalYen, "en"));
  await expect(row("Cancellation fee")).toContainText(formatYen(0, "en"));
  await expect(row("Refund to the guest")).toContainText(formatYen(totalYen, "en"));
  await expect(page.getByText("The guest gets a cancellation email in Korean.")).toBeVisible();
  await page.getByLabel("Note for the record (optional)").fill("Guest asked by phone");
  await page.getByRole("button", { name: "Cancel this booking" }).click();

  await expect(page).toHaveURL(new RegExp(`/en/admin/bookings/${id}\\?done=cancelled`));
  await expect(page.getByRole("status")).toHaveText("The booking is cancelled. The guest gets a cancellation email.");
  await expect(page.getByText("Guest asked by phone")).toBeVisible();
  await expect(page.locator("main")).toContainText("Refund #1 · Card");

  const email = await waitForEmail({ bookingId: id, kind: "booking_cancellation" });
  expect(email.locale).toBe("ko");
  expect(email.subject).toBe(`[Araha Stay] 예약이 취소되었습니다 (예약 번호: ${reference})`);
  expect(email.text).toContain(`환불 금액: ${formatYen(totalYen, "ko")}`);
  expect(errors).toEqual([]);
});

test("checks a same-day guest in and out", async ({ page, request }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "one same-day booking per run is enough");
  const tonight = { checkIn: plan.today, checkOut: addDays(plan.today, 1) };
  const { holdId } = await holdRoom(request, { slug: SLUGS.miyakojima, stay: tonight, offer: 2 });
  const booked = await placeBooking(request, { holdId, locale: "zh-CN", method: "alipay", force: "success" });
  expect(booked.outcome).toBe("confirmed");

  await page.goto(`/zh-CN/admin/bookings/${booked.booking.id}`);
  await page.getByRole("button", { name: "办理入住" }).click();
  await expect(page.getByRole("status")).toHaveText("已办理入住。");
  await expect(page.locator("main")).toContainText("已入住");
  await page.getByRole("button", { name: "办理退房" }).click();
  await expect(page.getByRole("status")).toHaveText("已办理退房。");
  await expect(page.getByText("当前状态下无法更改。")).toBeVisible();
});
