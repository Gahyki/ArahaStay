import { DEFAULT_SETTINGS } from "@gahyki/thehotel";
import { errorMessage } from "@gahyki/thehotel/client";
import { errorResponse } from "@gahyki/thehotel/http";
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

  it("goes on with the new hold's id, or the one this browser already has for the stay", () => {
    expect(holdOutcome(201, { data: { id: HOLD, status: "active" } })).toEqual({ kind: "held", holdId: HOLD });
    expect(holdOutcome(200, { data: { id: HOLD, status: "active" } })).toEqual({ kind: "held", holdId: HOLD });
  });

  it("never navigates to an id that is not a hold id", () => {
    expect(holdOutcome(201, { data: { id: "../admin" } })).toEqual({ kind: "error", code: null });
    expect(holdOutcome(202, { data: { id: HOLD } })).toMatchObject({ kind: "error" });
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

  it("keeps the code of any other refusal, never TheHotel's message", () => {
    const outcome = holdOutcome(400, refused("STAY_IN_PAST", {}, "Check-in cannot be in the past."));
    expect(outcome).toEqual({ kind: "error", code: "STAY_IN_PAST" });
    expect(reloadsOffers(outcome)).toBe(false);
  });

  it("keeps INTERNAL, which TheHotel sends with an English message whatever the locale", async () => {
    const response = errorResponse(new Error("database down"));
    expect(holdOutcome(response.status, await response.json())).toEqual({ kind: "error", code: "INTERNAL" });
  });

  it("has no code for route errors, unknown codes or answers that are not TheHotel's", () => {
    expect(holdOutcome(404, refused("NOT_FOUND", {}, "Not found"))).toEqual({ kind: "error", code: null });
    expect(holdOutcome(400, refused("toString"))).toEqual({ kind: "error", code: null });
    expect(holdOutcome(500, null)).toEqual({ kind: "error", code: null });
    expect(holdOutcome(502, "Bad gateway")).toEqual({ kind: "error", code: null });
  });
});

describe("what the guest reads", () => {
  const t = staysT("en");
  const message = (outcome: Parameters<typeof noticeMessage>[0], room: string | null = null, rooms = 1) =>
    noticeMessage(outcome, { room, rooms, holdMinutes: 15, locale: "en", t });

  it("says the room was just booked", () => {
    expect(message({ kind: "just_booked" }, "Double King")).toEqual({
      title: "Someone just booked it",
      body: "The last Double King for your dates was booked a moment ago. The rooms below are up to date.",
    });
    expect(message({ kind: "just_booked" }).body).toBe(
      "That room was booked a moment ago. The rooms below are up to date.",
    );
  });

  it("does not call it the last one when the guest asked for more rooms than are left", () => {
    expect(message({ kind: "just_booked" }, "Double King", 2).body).toBe(
      "Someone just booked a Double King, so fewer than 2 are left for your dates. The rooms below are up to date.",
    );
  });

  it("explains the hold limit, counted in bookings, and how long a hold lasts", () => {
    expect(message({ kind: "hold_limit", maxHolds: 3 })).toEqual({
      title: "Up to 3 bookings can be in progress at a time",
      body: "Finish or cancel a booking you've started, or try again in a few minutes: a hold ends 15 minutes after it starts.",
    });
    expect(message({ kind: "hold_limit", maxHolds: null }).title).toBe("You already have rooms on hold");
  });

  it("translates the code with TheHotel's messages, or uses its own when there is none or no answer came", () => {
    expect(message({ kind: "error", code: "STAY_IN_PAST" })).toEqual({
      title: errorMessage("STAY_IN_PAST", "en"),
      body: null,
    });
    expect(message({ kind: "error", code: null }).title).toBe("Something went wrong. Please try again.");
    expect(message({ kind: "network" }).title).toBe("We couldn't connect. Check your connection and try again.");
    expect(message({ kind: "rate_changed" }).title).toBe("This rate just changed");
  });

  it("speaks the page's language, server errors included", async () => {
    const ko = { room: null, rooms: 1, holdMinutes: 15, locale: "ko" as const, t: staysT("ko") };
    expect(noticeMessage({ kind: "just_booked" }, ko).title).toBe("방금 다른 고객님이 예약하셨습니다");
    const response = errorResponse(new Error("database down"));
    const outcome = holdOutcome(response.status, await response.json());
    if (outcome.kind !== "error") throw new Error("expected an error");
    const ja = noticeMessage(outcome, { ...ko, locale: "ja", t: staysT("ja") }).title;
    expect(ja).toBe(errorMessage("INTERNAL", "ja"));
    expect(ja).not.toMatch(/[A-Za-z]/);
  });
});
