import { holdAnyRoom } from "../support/api";
import { holdOf, setNightRate } from "../support/db";
import { watchForErrors } from "../support/errors";
import { text } from "../support/messages";
import { openStay } from "../support/plan";
import { expect, test } from "../support/test";
import { chooseMethod, fillGuest, pay } from "./helpers";

// TheHotel never books a hold at a price that moved since it was made: it releases it, and the guest chooses again.
// Each project has its own night (OPEN_STAYS.price), so no other test sees these rates.
const roomsAgain = text("en", "booking", "screens.backToRooms");

test("a price that moved after the room was chosen sends the guest back to the rooms, before or after typing", async ({
  page,
}, testInfo) => {
  // POST /bookings answers 409 PRICE_CHANGED, which the browser logs as a failed resource.
  const errors = await watchForErrors(page, { allowNetworkErrors: true });
  const stay = openStay("price", 0, testInfo);
  // Each plan's rate day as the seed left it (an off or top season night has one), put back afterwards.
  const moved: [string, number | null][] = [];
  const movePrice = async (holdId: string) => {
    const { ratePlanId } = await holdOf(holdId);
    moved.push([ratePlanId, await setNightRate(ratePlanId, stay.checkIn, 99_000)]);
  };
  const putBack = async () => {
    for (const [ratePlanId, seeded] of moved.splice(0).reverse()) await setNightRate(ratePlanId, stay.checkIn, seeded);
  };
  try {
    // Before the guest types: the page says so at once, with the new total, and gives the hold back.
    const before = await holdAnyRoom(page.request, stay, 0, "en");
    await movePrice(before);
    await page.goto(`/en/book/${before}`);
    const notice = page.getByTestId("screen-price_changed");
    await expect(notice).toContainText(text("en", "booking", "screens.priceChanged.body"));
    await expect(notice).toContainText(text("en", "booking", "screens.priceChanged.newTotal"));
    await expect(page.getByTestId("pay-step")).toHaveCount(0);
    await notice.getByRole("button", { name: roomsAgain }).click();
    await page.waitForURL(/\/en\/stays\/[a-z-]+\?checkIn=/);
    expect(await holdOf(before)).toMatchObject({ status: "released", releaseReason: "guest_abandoned" });
    await putBack();

    // After: POST /bookings is refused with PRICE_CHANGED, which already gave the hold back.
    const after = await holdAnyRoom(page.request, stay, 0, "en");
    await page.goto(`/en/book/${after}`);
    await fillGuest(page, "en");
    await chooseMethod(page, "card");
    await movePrice(after);
    await pay(page, testInfo);
    await expect(page.getByTestId("screen-price_changed")).toBeVisible();
    expect(await holdOf(after)).toMatchObject({ status: "released", releaseReason: "price_changed" });
    await page.reload();
    const again = page.getByTestId("screen-price_changed");
    await expect(again).toContainText(text("en", "booking", "screens.priceChanged.newTotal"));
    await again.getByRole("link", { name: roomsAgain }).click();
    await page.waitForURL(/\/en\/stays\/[a-z-]+\?checkIn=/);
    expect(errors).toEqual([]);
  } finally {
    await putBack();
  }
});
