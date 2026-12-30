import { request as http } from "node:http";
import { request as newRequest } from "@playwright/test";
import { holdRoom, placeBooking } from "../support/api";
import { openStay, SLUGS } from "../support/plan";
import { adminBaseURL } from "../support/servers";
import { expect, test } from "../support/test";

// Admin is refused (the 404 page) unless the guard's four conditions hold, and for cross-site requests.

const admin = new URL(adminBaseURL);

/** A request with any Host header, as a DNS-rebinding page would send; browsers and fetch cannot set it. */
function getWithHost(path: string, host: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const call = http({ host: admin.hostname, port: admin.port, path, headers: { host } }, (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => {
        body += chunk;
      });
      response.on("end", () => resolve({ status: response.statusCode ?? 0, body }));
    });
    call.on("error", reject);
    call.end();
  });
}

test.describe("on a server without ADMIN_LOCAL_ACCESS", () => {
  for (const path of ["/en/admin", "/ja/admin/inventory", "/ko/admin/bookings/0b5c6a1e-3f7d-4c2a-9e1b-2d4f6a8c0e12"]) {
    test(`${path} is the 404 page, never indexed`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(404);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.locator("main")).not.toContainText("SEED0000");
    });
  }

  test("the admin API answers 403", async ({ request }) => {
    const response = await request.get("/api/hotel/admin/bookings");
    expect(response.status()).toBe(403);
    expect((await response.json()).error.code).toBe("ADMIN_ACCESS_DENIED");
  });
});

test.describe("on the local admin server", () => {
  test.use({ baseURL: adminBaseURL });

  test("opens for the loopback Host it serves", async ({ request }) => {
    const response = await request.get("/en/admin");
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).toContain('<meta name="robots" content="noindex, nofollow"/>');
    expect((await getWithHost("/en/admin", `localhost:${admin.port}`)).status).toBe(200);
  });

  test("refuses a foreign Host header (DNS rebinding)", async () => {
    for (const host of [`rebind.example:${admin.port}`, "127.0.0.1", `203.0.113.10:${admin.port}`]) {
      const response = await getWithHost("/en/admin", host);
      expect(response.status, host).toBe(404);
      expect(response.body).not.toContain("SEED0000");
    }
  });

  test("refuses cross-site requests, pages and API alike", async ({ request }) => {
    for (const site of ["cross-site", "same-site"]) {
      const page = await request.get("/en/admin", { headers: { "sec-fetch-site": site } });
      expect(page.status(), site).toBe(404);
      const api = await request.get("/api/hotel/admin/bookings", { headers: { "sec-fetch-site": site } });
      expect(api.status(), site).toBe(403);
    }
    expect((await request.get("/api/hotel/admin/bookings")).status()).toBe(200);
  });
});

test("a Server Action replayed against a server without the opt-in changes nothing", async ({ request }, testInfo) => {
  const admin = await newRequest.newContext({ baseURL: adminBaseURL });
  const { holdId } = await holdRoom(admin, { slug: SLUGS.arahaBeach, stay: openStay("admin", 2, testInfo) });
  const { booking } = await placeBooking(admin, { holdId, locale: "en", method: "card" });
  const page = `/en/admin/bookings/${booking.id}/cancel`;
  // The cancel form's action id, from the admin server (both servers run the same build).
  const action = /name="(\$ACTION_ID_[0-9a-f]+)"/.exec(await (await admin.get(page)).text())?.[1] ?? "";
  expect(action).not.toBe("");
  const replayed = await request.post(page, {
    multipart: { [action]: "", bookingId: booking.id, locale: "en" },
    maxRedirects: 0,
  });
  expect(replayed.status()).toBe(404);
  const after = await admin.get(`/api/hotel/admin/bookings/${booking.id}`);
  expect((await after.json()).data.status).toBe("confirmed");
  await admin.dispose();
});
