import { type APIRequestContext, expect, test } from "@playwright/test";
import { watchForErrors } from "../support/errors";
import { openStay, SLUGS } from "../support/plan";
import { adminBaseURL } from "../support/servers";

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
