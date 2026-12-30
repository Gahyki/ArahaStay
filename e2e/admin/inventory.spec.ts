import { formatHotelDate } from "@gahyki/thehotel/client";
import type { APIRequestContext } from "@playwright/test";
import { holdRoom } from "../support/api";
import { watchForErrors } from "../support/errors";
import { openStay, SLUGS } from "../support/plan";
import { adminBaseURL } from "../support/servers";
import { expect, test } from "../support/test";

test.use({ baseURL: adminBaseURL });

async function searchSlugs(request: APIRequestContext, stay: { checkIn: string; checkOut: string }): Promise<string[]> {
  const response = await request.get(`/api/hotel/search?${new URLSearchParams({ ...stay, adults: "2", rooms: "1" })}`);
  expect(response.ok()).toBe(true);
  const { data } = (await response.json()) as { data: { hits: Array<{ slug: string }> } };
  return data.hits.map((hit) => hit.slug).sort();
}

test("stop-sell in the inventory calendar makes search show the night sold out", async ({
  page,
  request,
}, testInfo) => {
  const errors = await watchForErrors(page);
  const stay = openStay("admin", 1, testInfo);
  const properties = await request.get("/api/hotel/admin/properties");
  const { data } = (await properties.json()) as { data: Array<{ slug: string; roomTypes: Array<{ id: string }> }> };
  const roomType = data.find((property) => property.slug === SLUGS.miyakojima)?.roomTypes[0]?.id ?? "";
  expect(await searchSlugs(request, stay)).toContain(SLUGS.miyakojima);

  await page.goto(`/ja/admin/inventory?${new URLSearchParams({ roomType, month: stay.checkIn.slice(0, 7) })}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("在庫");
  const night = page.locator(`li[data-date="${stay.checkIn}"]`);
  await expect(night).toContainText("/");

  const setSales = async (choice: string) => {
    await page.getByLabel("開始日（宿泊日）").fill(stay.checkIn);
    await page.getByLabel("終了日（宿泊日）").fill(stay.checkIn);
    await page.getByLabel(choice).check();
    await page.getByLabel("この施設のすべての客室タイプに適用する").check();
    await page.getByRole("button", { name: "保存する" }).click();
    await expect(page.getByRole("status")).toHaveText("1泊分を更新しました。");
  };

  await setSales("販売を停止する");
  await expect(night).toHaveAttribute("data-stop-sell", "true");
  await expect(night).toContainText("販売停止");
  expect(await searchSlugs(request, stay)).not.toContain(SLUGS.miyakojima);
  const detail = await request.get(
    `/api/hotel/properties/${SLUGS.miyakojima}?${new URLSearchParams({ ...stay, adults: "2" })}`,
  );
  expect(((await detail.json()) as { data: { offers: unknown[] } }).data.offers).toEqual([]);

  await setSales("販売を再開する");
  await expect(night).not.toHaveAttribute("data-stop-sell", "true");
  expect(await searchSlugs(request, stay)).toContain(SLUGS.miyakojima);
  expect(errors).toEqual([]);
});

test("refuses a range with nothing to change", async ({ page }) => {
  await page.goto("/en/admin/inventory");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("main").getByRole("alert")).toHaveText("Choose rooms for sale or a sales change.");
});

test("lowering every room type is refused before any is written when one night has rooms in use", async ({
  page,
  request,
}, testInfo) => {
  const stay = openStay("admin", 3, testInfo);
  const properties = await request.get("/api/hotel/admin/properties");
  const { data } = (await properties.json()) as {
    data: Array<{ slug: string; roomTypes: Array<{ id: string; name: { en: string } }> }>;
  };
  const rooms = data.find((property) => property.slug === SLUGS.arahaBeach)?.roomTypes ?? [];
  const totals = async () =>
    Promise.all(
      rooms.map(async (room) => {
        const query = new URLSearchParams({ roomTypeId: room.id, from: stay.checkIn, to: stay.checkOut });
        const response = await request.get(`/api/hotel/admin/inventory?${query}`);
        return ((await response.json()) as { data: Array<{ total: number }> }).data[0]?.total;
      }),
    );
  const before = await totals();
  // The last room type, top tier first, gets a guest's hold; the ones before it would be written first.
  const last = rooms.at(-1);
  await holdRoom(request, { slug: SLUGS.arahaBeach, stay, offer: rooms.length - 1 });

  await page.goto(
    `/en/admin/inventory?${new URLSearchParams({ roomType: rooms[0]?.id ?? "", month: stay.checkIn.slice(0, 7) })}`,
  );
  await page.getByLabel("First night").fill(stay.checkIn);
  await page.getByLabel("Last night").fill(stay.checkIn);
  await page.getByLabel("Rooms for sale").fill("0");
  await page.getByLabel("Apply to every room type at this property").check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("main").getByRole("alert")).toHaveText(
    `Nothing was saved. ${last?.name.en} has more rooms held or booked on ${formatHotelDate(stay.checkIn, "en")} than that number.`,
  );
  expect(await totals()).toEqual(before);
});

test("a month outside the calendar shows the current month", async ({ page }) => {
  await page.goto("/en/admin/inventory");
  const current = await page.getByRole("heading", { level: 3 }).textContent();
  for (const month of ["9999-12", "0000-01"]) {
    const response = await page.goto(`/en/admin/inventory?month=${month}`);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 3 })).toHaveText(current ?? "");
  }
});

test("refusals in staff's words: a reversed range, and which room types a late refusal left saved", async ({
  page,
  request,
}) => {
  await page.goto("/en/admin/inventory");
  await page.getByLabel("First night").fill("2027-09-02");
  await page.getByLabel("Last night").fill("2027-09-01");
  await page.getByLabel("Rooms for sale").fill("1");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("main").getByRole("alert")).toHaveText("The last night is before the first night.");

  const { data } = (await (await request.get("/api/hotel/admin/properties")).json()) as {
    data: Array<{ slug: string; roomTypes: Array<{ id: string; name: { en: string } }> }>;
  };
  const [first, second] = data.find((property) => property.slug === SLUGS.arahaBeach)?.roomTypes ?? [];
  const query = new URLSearchParams({ error: "INVENTORY_BELOW_ALLOCATED", savedFor: `${first?.id},${second?.id}` });
  await page.goto(`/en/admin/inventory?${query}`);
  await expect(page.locator("main").getByRole("alert")).toHaveText(
    "The room count cannot be lower than the rooms already held or booked for that night. " +
      `Saved for ${first?.name.en} and ${second?.name.en} only; the other room types were not changed.`,
  );
});
