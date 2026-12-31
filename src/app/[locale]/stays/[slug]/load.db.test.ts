import { type Clock, createHotelDeps, type IsoDate, type Stay } from "@gahyki/thehotel";
import { setInventory } from "@gahyki/thehotel/admin";
import { addDays, localToInstant, nightsBetween } from "@gahyki/thehotel/dates";
import { createTestAdmin } from "@gahyki/thehotel/testing";
import { describeDb } from "@gahyki/thehotel/testing/vitest";
import { beforeAll, expect, it } from "vitest";
import { noRoomReason, roomCards } from "@/components/rooms/room-view";
import { staysT } from "@/components/rooms/test-data";
import { SITE_TIME_ZONE } from "@/i18n/hotel";
import { occupancyOf } from "@/lib/stay-query";
import { buildSeed } from "@/seed/build.ts";
import { SLUGS } from "@/seed/plan.ts";
import { writeSeed } from "@/seed/write.ts";
import { SITE_SETTINGS } from "@/server/settings";
import { loadStayPage } from "./load";

const TODAY = "2026-12-30" as IsoDate;
const TOMORROW = addDays(TODAY, 1);
const seed = buildSeed(TODAY);
const open = seed.plan.open[0];
const midnight = localToInstant(TOMORROW, "00:00", SITE_TIME_ZONE);

const at = (time: Date): Clock => ({ now: () => time });
// The page reads the URL a millisecond before midnight in Tokyo; TheHotel checks the stay after it.
function acrossMidnight(): Clock {
  let reads = 0;
  return { now: () => (reads++ === 0 ? new Date(midnight.getTime() - 1) : midnight) };
}

describeDb("the property page's data", (database) => {
  const load = (clock: Clock, slug: string, search: string) =>
    loadStayPage(createHotelDeps({ db: database().db, clock, settings: SITE_SETTINGS }), slug, search);
  const morning = at(localToInstant(TODAY, "09:00", SITE_TIME_ZONE));
  const openStay = `checkIn=${open?.checkIn}&checkOut=${open?.checkOut}`;
  const tonight = `checkIn=${TODAY}&checkOut=${TOMORROW}`;

  beforeAll(async () => {
    await writeSeed(database().db, seed);
  });

  it("reads the stay and guests from the URL and loads the live offers", async () => {
    const data = await load(morning, SLUGS.arahaStay, `${openStay}&guests=3`);
    expect(data?.query).toMatchObject({ stay: open, guests: 3 });
    expect(data?.issues).toEqual([]);
    expect(data?.detail.offers?.length).toBeGreaterThan(0);
  });

  it("counts the rooms of each room type it did not offer: free on all nights, and the most on any night", async () => {
    const byCode = async (search: string) => {
      const data = await load(morning, SLUGS.arahaStay, search);
      const codes = new Map(data?.detail.roomTypes.map((room) => [room.id, room.code]));
      return Object.fromEntries([...(data?.units ?? [])].map(([id, units]) => [codes.get(id), units]));
    };
    // The Large Family Suite has two units, so only it is offered as two rooms.
    expect(await byCode(`${openStay}&guests=6&rooms=2`)).toEqual({
      "royal-family-suite": { available: 1, total: 1 },
      "family-suite": { available: 1, total: 1 },
    });
    const oneLeft = `checkIn=${seed.plan.oneLeft.checkIn}&checkOut=${seed.plan.oneLeft.checkOut}`;
    expect((await byCode(`${oneLeft}&guests=6&rooms=2`))["large-family-suite"]).toEqual({ available: 1, total: 2 });
    expect(await byCode(`${openStay}&guests=2`)).toEqual({});
    expect(await byCode("guests=2")).toEqual({});
  });

  it("reads a night staff lowered as one room fewer free, not as a room type too small for the party", async () => {
    // Three nights; staff took one Large Family Suite out of service on the first and the last.
    const stay = { checkIn: seed.plan.open[1]?.checkIn, checkOut: seed.plan.open[3]?.checkOut } as Stay;
    expect(nightsBetween(stay.checkIn, stay.checkOut)).toBe(3);
    const dates = `checkIn=${stay.checkIn}&checkOut=${stay.checkOut}`;
    const large = (await load(morning, SLUGS.arahaStay, dates))?.detail.roomTypes.find(
      (room) => room.code === "large-family-suite",
    );
    if (!large) throw new Error("no Large Family Suite");
    const deps = createHotelDeps({ db: database().db, clock: morning, settings: SITE_SETTINGS });
    const admin = await createTestAdmin();
    for (const from of [stay.checkIn, addDays(stay.checkOut, -1)])
      await setInventory(deps, admin, { roomTypeId: large.id, from, to: addDays(from, 1), total: 1 });

    const data = await load(morning, SLUGS.arahaStay, `${dates}&guests=16&rooms=2`);
    if (!data) throw new Error("the building should load");
    expect(data.units.get(large.id)).toEqual({ available: 1, total: 2 });
    const context = { locale: "en" as const, t: staysT("en"), now: data.now, occupancy: occupancyOf(data.query) };
    const cards = roomCards(data.detail, { ...context, units: data.units });
    expect(cards.find((card) => card.id === large.id)?.availability).toMatchObject({
      kind: "fewer",
      text: staysT("en")("rooms.onlyFree", { count: 1 }),
      fitsWhenFree: true,
    });
    // Both its rooms sleep the 16 on other dates: try other dates, not "not enough beds".
    expect(noRoomReason(cards)).toBe("sold_out");
  });

  it("tells a party the night is booked, not that no room sleeps it, when one of the rooms that would is taken", async () => {
    // As the page reads it: 16 guests in two rooms fit the two Large Family Suites, and one is booked on oneLeft.
    const reason = async (search: string) => {
      const data = await load(morning, SLUGS.arahaStay, `${search}&guests=16&rooms=2`);
      if (!data) throw new Error("the building should load");
      const occupancy = occupancyOf(data.query);
      const cards = roomCards(data.detail, {
        locale: "en",
        t: staysT("en"),
        now: data.now,
        occupancy,
        units: data.units,
      });
      return noRoomReason(cards);
    };
    const { oneLeft } = seed.plan;
    expect(await reason(`checkIn=${oneLeft.checkIn}&checkOut=${oneLeft.checkOut}`)).toBe("sold_out");
    expect(await reason(openStay)).toBeNull();
  });

  it("ignores a bad tier, which this page does not use, and keeps every other problem with the link", async () => {
    expect((await load(morning, SLUGS.arahaStay, `${openStay}&tier=bogus`))?.issues).toEqual([]);
    expect((await load(morning, SLUGS.arahaStay, `${openStay}&guests=0`))?.issues).toEqual(["OCCUPANCY_INVALID"]);
  });

  it("shows the property without prices when the stay turns invalid at midnight in Tokyo", async () => {
    const data = await load(acrossMidnight(), SLUGS.arahaStay, tonight);
    expect(data).toMatchObject({ query: { stay: null }, issues: ["STAY_IN_PAST"] });
    expect(data?.detail).toMatchObject({ slug: SLUGS.arahaStay, offers: null });
  });

  it("has nothing (the 404 page) for an unknown property, at midnight too", async () => {
    expect(await load(morning, "no-such-place", tonight)).toBeNull();
    expect(await load(acrossMidnight(), "no-such-place", tonight)).toBeNull();
  });
});
