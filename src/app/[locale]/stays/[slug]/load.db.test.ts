import { type Clock, createHotelDeps, type IsoDate } from "@gahyki/thehotel";
import { addDays, hotelLocalToInstant } from "@gahyki/thehotel/dates";
import { describeDb } from "@gahyki/thehotel/testing/vitest";
import { beforeAll, expect, it } from "vitest";
import { buildSeed } from "@/seed/build.ts";
import { SLUGS } from "@/seed/plan.ts";
import { writeSeed } from "@/seed/write.ts";
import { loadStayPage } from "./load";

const TODAY = "2026-12-30" as IsoDate;
const TOMORROW = addDays(TODAY, 1);
const seed = buildSeed(TODAY);
const open = seed.plan.open[0];
const midnight = hotelLocalToInstant(TOMORROW, "00:00");

const at = (time: Date): Clock => ({ now: () => time });
// The page reads the URL a millisecond before midnight in Tokyo; TheHotel checks the stay after it.
function acrossMidnight(): Clock {
  let reads = 0;
  return { now: () => (reads++ === 0 ? new Date(midnight.getTime() - 1) : midnight) };
}

describeDb("the property page's data", (database) => {
  const load = (clock: Clock, slug: string, search: string) =>
    loadStayPage(createHotelDeps({ db: database().db, clock }), slug, search);
  const morning = at(hotelLocalToInstant(TODAY, "09:00"));
  const openStay = `checkIn=${open?.checkIn}&checkOut=${open?.checkOut}`;
  const tonight = `checkIn=${TODAY}&checkOut=${TOMORROW}`;

  beforeAll(async () => {
    await writeSeed(database().db, seed);
  });

  it("reads the stay and guests from the URL and loads the live offers", async () => {
    const data = await load(morning, SLUGS.arahaBeach, `${openStay}&guests=3`);
    expect(data?.query).toMatchObject({ stay: open, guests: 3 });
    expect(data?.issues).toEqual([]);
    expect(data?.detail.offers?.length).toBeGreaterThan(0);
  });

  it("ignores a bad tier, which this page does not use, and keeps every other problem with the link", async () => {
    expect((await load(morning, SLUGS.arahaBeach, `${openStay}&tier=bogus`))?.issues).toEqual([]);
    expect((await load(morning, SLUGS.arahaBeach, `${openStay}&guests=0`))?.issues).toEqual(["OCCUPANCY_INVALID"]);
  });

  it("shows the property without prices when the stay turns invalid at midnight in Tokyo", async () => {
    const data = await load(acrossMidnight(), SLUGS.arahaBeach, tonight);
    expect(data).toMatchObject({ query: { stay: null }, issues: ["STAY_IN_PAST"] });
    expect(data?.detail).toMatchObject({ slug: SLUGS.arahaBeach, offers: null });
  });

  it("has nothing (the 404 page) for an unknown property, at midnight too", async () => {
    expect(await load(morning, "no-such-place", tonight)).toBeNull();
    expect(await load(acrossMidnight(), "no-such-place", tonight)).toBeNull();
  });
});
