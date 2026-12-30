import type { APIRequestContext } from "@playwright/test";
import { guests, holdAnyRoom } from "../support/api";
import { bookingsOfHold, cancelBookingsOf, succeeded } from "../support/db";
import { openStay, SLUGS } from "../support/plan";
import { expect, test } from "../support/test";

// Many guests at once, each with their own connection, as separate browsers would be.
const RACERS = 8;

type Offer = { tier: { kind: string }; availableRooms: number; ratePlans: { ratePlanId: string }[] };

async function doubleKing(request: APIRequestContext, stay: { checkIn: string; checkOut: string }) {
  const query = new URLSearchParams({ ...stay, adults: "2", children: "0", rooms: "1" });
  const response = await request.get(`/api/hotel/properties/${SLUGS.arahaBeach}?${query}`);
  const offers = (await response.json()).data.offers as Offer[];
  return offers.find((offer) => offer.tier.kind === "double_king") ?? null;
}

test("the last room: of many holds sent at once, exactly one wins", async ({ playwright, request }, testInfo) => {
  const stay = openStay("race", 0, testInfo);
  const offer = await doubleKing(request, stay);
  expect(offer?.availableRooms).toBe(2);
  const ratePlanId = offer?.ratePlans[0]?.ratePlanId;
  const body = { ratePlanId, ...stay, adults: 2, children: 0, rooms: 1 };
  // One of the two Double King rooms goes first, so one is left.
  expect((await request.post("/api/hotel/holds", { data: body })).status()).toBe(201);

  const racers = await Promise.all(
    Array.from({ length: RACERS }, () => playwright.request.newContext({ baseURL: testInfo.project.use.baseURL })),
  );
  try {
    const answers = await Promise.all(
      racers.map(async (racer) => {
        const response = await racer.post("/api/hotel/holds", { data: body });
        return { status: response.status(), body: await response.json() };
      }),
    );
    expect(answers.filter((answer) => answer.status === 201)).toHaveLength(1);
    const refused = answers.filter((answer) => answer.status !== 201);
    expect(refused).toHaveLength(RACERS - 1);
    for (const answer of refused) {
      expect(answer.status).toBe(409);
      expect(answer.body.error.code).toBe("INVENTORY_UNAVAILABLE");
    }
    // Nothing is left to sell: Double King is gone from the offers.
    expect(await doubleKing(request, stay)).toBeNull();
  } finally {
    await Promise.all(racers.map((racer) => racer.dispose()));
  }
});

test("one hold paid from several tabs at once makes one booking and one charge", async ({ request }, testInfo) => {
  const stay = openStay("race", 1, testInfo);
  const holdId = await holdAnyRoom(request, stay, 0);
  const place = () =>
    request.post("/api/hotel/bookings?locale=ko", {
      data: { holdId, guest: guests.ko, payment: { method: "card", token: "tok_mock_e2e" }, acceptTerms: true },
    });
  try {
    const answers = await Promise.all(Array.from({ length: 4 }, place));
    const ids = new Set<string>();
    for (const answer of answers) {
      const json = await answer.json();
      if (answer.ok()) ids.add(json.data.booking.id);
      // A tab that arrives while another's payment is running is told so, never charged again.
      else expect([answer.status(), json.error.code]).toEqual([409, "PAYMENT_IN_PROGRESS"]);
    }
    expect(ids.size).toBe(1);
    await expect
      .poll(async () => {
        const bookings = await bookingsOfHold(holdId);
        const [booking] = bookings;
        return [bookings.length, booking?.status, booking && succeeded(booking, "authorize")];
      })
      .toEqual([1, "confirmed", 1]);
  } finally {
    await cancelBookingsOf(holdId);
  }
});
