import { DEFAULT_SETTINGS } from "@gahyki/thehotel";
import { describe, expect, it } from "vitest";
import { readStayQuery } from "@/lib/stay-query";
import { holdOutcome, holdRequest, holdStayOf, noticeMessage, reloadsOffers } from "./hold-request";
import { staysT } from "./test-data";

const context = { now: new Date("2026-12-29T15:30:00Z"), settings: DEFAULT_SETTINGS };
const fromUrl = (search: string) => holdStayOf(readStayQuery(new URLSearchParams(search), context).query);
const RATE_PLAN = "00000000-0000-4000-8000-000000000042";
const HOLD = "3f2c4f6e-8d1a-4b7c-9e2f-0a1b2c3d4e5f";

describe("the hold request", () => {
  it("takes the stay and guests from the URL and the rate plan the guest chose", () => {
    const stay = fromUrl("checkIn=2027-01-05&checkOut=2027-01-07&guests=3&rooms=2");
    expect(stay).toEqual({ checkIn: "2027-01-05", checkOut: "2027-01-07", adults: 3, children: 0, rooms: 2 });
    const { url, init } = holdRequest(stay ?? expect.fail(), RATE_PLAN, "zh-TW");
    expect(url).toBe("/api/hotel/holds?locale=zh-TW");
    expect(init).toMatchObject({ method: "POST", headers: { "content-type": "application/json" } });
    expect(JSON.parse(String(init.body))).toEqual({
      ratePlanId: RATE_PLAN,
      checkIn: "2027-01-05",
      checkOut: "2027-01-07",
      adults: 3,
      children: 0,
      rooms: 2,
    });
  });

  it("uses the URL's defaults of 2 guests in 1 room", () => {
    expect(fromUrl("checkIn=2027-01-05&checkOut=2027-01-06")).toMatchObject({ adults: 2, children: 0, rooms: 1 });
  });

  it("has nothing to send before dates are chosen or when the URL's dates are bad", () => {
    expect(fromUrl("guests=2")).toBeNull();
    expect(fromUrl("checkIn=2027-02-29&checkOut=2027-03-01")).toBeNull();
  });
});

describe("TheHotel's answer", () => {
  const refused = (code: string, details: object = {}, message = "Translated by TheHotel") => ({
    error: { code, message, details },
  });

  it("goes on with the new hold's id", () => {
    expect(holdOutcome(201, { data: { id: HOLD, status: "active" } })).toEqual({ kind: "held", holdId: HOLD });
  });

  it("never navigates to an id that is not a hold id", () => {
    expect(holdOutcome(201, { data: { id: "../admin" } })).toEqual({ kind: "error", message: null });
    expect(holdOutcome(200, { data: { id: HOLD } })).toMatchObject({ kind: "error" });
  });

  it("maps INVENTORY_UNAVAILABLE to 'just booked' and reloads the offers", () => {
    const outcome = holdOutcome(409, refused("INVENTORY_UNAVAILABLE"));
    expect(outcome).toEqual({ kind: "just_booked" });
    expect(reloadsOffers(outcome)).toBe(true);
  });

  it("maps a rate that went away to 'rate changed' and reloads the offers", () => {
    for (const code of ["RATE_NOT_AVAILABLE", "RATE_PLAN_NOT_FOUND"]) {
      const outcome = holdOutcome(409, refused(code));
      expect(outcome).toEqual({ kind: "rate_changed" });
      expect(reloadsOffers(outcome)).toBe(true);
    }
  });

  it("maps HOLD_LIMIT_REACHED to its own state, with the cap when TheHotel sends it", () => {
    const outcome = holdOutcome(429, refused("HOLD_LIMIT_REACHED", { maxActiveHoldsPerClient: 3 }));
    expect(outcome).toEqual({ kind: "hold_limit", maxHolds: 3 });
    expect(reloadsOffers(outcome)).toBe(false);
    expect(holdOutcome(429, refused("HOLD_LIMIT_REACHED"))).toEqual({ kind: "hold_limit", maxHolds: null });
  });

  it("shows TheHotel's translated message for any other refusal", () => {
    const outcome = holdOutcome(400, refused("STAY_IN_PAST", {}, "Check-in cannot be in the past."));
    expect(outcome).toEqual({ kind: "error", message: "Check-in cannot be in the past." });
    expect(reloadsOffers(outcome)).toBe(false);
    expect(holdOutcome(500, null)).toEqual({ kind: "error", message: null });
    expect(holdOutcome(502, "Bad gateway")).toEqual({ kind: "error", message: null });
  });
});

describe("what the guest reads", () => {
  const t = staysT("en");
  const message = (outcome: Parameters<typeof noticeMessage>[0], room: string | null = null) =>
    noticeMessage(outcome, { room, holdMinutes: 15, t });

  it("says the room was just booked", () => {
    expect(message({ kind: "just_booked" }, "Double King")).toEqual({
      title: "Someone just booked it",
      body: "The last Double King for your dates was booked a moment ago. The rooms below are up to date.",
    });
    expect(message({ kind: "just_booked" }).body).toBe(
      "That room was booked a moment ago. The rooms below are up to date.",
    );
  });

  it("explains the hold limit and how long a hold lasts", () => {
    expect(message({ kind: "hold_limit", maxHolds: 3 })).toEqual({
      title: "Up to 3 rooms can be on hold at a time",
      body: "Finish or cancel a booking you've started, or try again in a few minutes: a hold ends 15 minutes after it starts.",
    });
    expect(message({ kind: "hold_limit", maxHolds: null }).title).toBe("You already have rooms on hold");
  });

  it("uses TheHotel's message, or its own when there is none or no answer came", () => {
    expect(message({ kind: "error", message: "Sorry." })).toEqual({ title: "Sorry.", body: null });
    expect(message({ kind: "error", message: null }).title).toBe("Something went wrong. Please try again.");
    expect(message({ kind: "network" }).title).toBe("We couldn't connect. Check your connection and try again.");
    expect(message({ kind: "rate_changed" }).title).toBe("This rate just changed");
  });

  it("speaks the page's language", () => {
    expect(noticeMessage({ kind: "just_booked" }, { room: null, holdMinutes: 15, t: staysT("ko") }).title).toBe(
      "방금 다른 고객님이 예약하셨습니다",
    );
  });
});
