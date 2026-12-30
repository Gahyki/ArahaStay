import { createHotelDeps, type HotelDeps, type IsoDate } from "@gahyki/thehotel";
import { placeBooking, toPublicBookingView } from "@gahyki/thehotel/booking";
import { freeCancellationDeadline } from "@gahyki/thehotel/cancellation";
import { formatHotelDateTime } from "@gahyki/thehotel/client";
import { hotelLocalToInstant } from "@gahyki/thehotel/dates";
import { renderPolicyText } from "@gahyki/thehotel/i18n";
import { createHold, releaseHold } from "@gahyki/thehotel/inventory";
import { getPropertyDetail } from "@gahyki/thehotel/search";
import { createFakePaymentPort, createTestClock, expireHoldNow, type FakeOutcome } from "@gahyki/thehotel/testing";
import { describeDb } from "@gahyki/thehotel/testing/vitest";
import { beforeAll, expect, it } from "vitest";
import { toGuestInput } from "@/components/booking/guest-form";
import { reviewLines } from "@/components/booking/review-lines";
import { buildSeed } from "@/seed/build";
import { SLUGS } from "@/seed/plan";
import { writeSeed } from "@/seed/write";
import { declinedAnswer, pendingAnswer, wireBooking } from "@/server/booking-answers";
import { findBooking, findBookingOfHold, findHold } from "@/server/load";
import { holdPageState, returnPageState } from "./state";

const TODAY = "2026-12-30" as IsoDate;
const seed = buildSeed(TODAY);
const couple = { adults: 2, children: 0, rooms: 1 };

describeDb("the booking pages' reads", (database) => {
  let deps: HotelDeps;
  const now = () => deps.clock.now();

  const flexiblePlan = async (stay = seed.plan.open[0]) => {
    if (!stay) throw new Error("no open night");
    const detail = await getPropertyDetail(deps, { slug: SLUGS.arahaBeach }, { stay, occupancy: couple });
    const offer = detail.offers?.find((room) => room.tier.kind === "double_king");
    const plan = offer?.ratePlans.find((ratePlan) => ratePlan.refundable);
    if (!plan) throw new Error("no flexible Double King plan");
    return { stay, ratePlanId: plan.ratePlanId };
  };

  beforeAll(async () => {
    await writeSeed(database().db, seed);
    deps = createHotelDeps({ db: database().db, clock: createTestClock(hotelLocalToInstant(TODAY, "09:00")) });
  });

  it("finds nothing for ids that are not TheHotel's, or unknown ones", async () => {
    expect(await findHold(deps, "return")).toBeNull();
    expect(await findBookingOfHold(deps, "return")).toBeNull();
    expect(await findBookingOfHold(deps, "00000000-0000-4000-8000-000000000000")).toBeNull();
    expect(await findHold(deps, "00000000-0000-4000-8000-000000000000")).toBeNull();
    expect(await findBooking(deps, undefined)).toBeNull();
    expect(await findBooking(deps, "x'; drop table")).toBeNull();
    expect(await findBooking(deps, "00000000-0000-4000-8000-000000000000")).toBeNull();
  });

  it("opens step 3 for a fresh hold and shows its review lines, policy and JST deadline", async () => {
    const { stay, ratePlanId } = await flexiblePlan();
    const created = await createHold(deps, { ratePlanId, stay, occupancy: couple, clientKey: null });
    const hold = await findHold(deps, created.id);
    if (!hold) throw new Error("hold not found");
    expect(holdPageState(hold, null, now())).toEqual({ kind: "open", bookingId: null });
    expect(reviewLines(hold.quote).reduce((sum, line) => sum + line.amountYen, 0)).toBe(hold.quote.totalYen);
    expect(hold.quote.lines.some((line) => line.kind === "consumption_tax")).toBe(true);

    // Araha Beach: free until 48 hours before the 15:00 check-in, Japan time.
    const deadline = freeCancellationDeadline(hold.policy);
    expect(deadline?.getTime()).toBe(hotelLocalToInstant(stay.checkIn, "15:00").getTime() - 48 * 3_600_000);
    expect(renderPolicyText(hold.policy, "ja")).toContain(formatHotelDateTime(deadline as Date, "ja"));
    expect(renderPolicyText(hold.policy, "en")).toContain("JST");
  });

  it("shows the expired panel once the hold runs out or is given back", async () => {
    const { stay, ratePlanId } = await flexiblePlan(seed.plan.open[1]);
    const expiring = await createHold(deps, { ratePlanId, stay, occupancy: couple, clientKey: null });
    await expireHoldNow(database().db, expiring.id, now());
    expect(holdPageState(await findHold(deps, expiring.id), null, now())).toEqual({ kind: "expired" });

    const released = await createHold(deps, { ratePlanId, stay, occupancy: couple, clientKey: null });
    await releaseHold(deps, released.id, "guest_abandoned");
    expect(holdPageState(await findHold(deps, released.id), null, now())).toEqual({ kind: "expired" });
  });

  const guestOf = (email: string) =>
    toGuestInput(
      {
        givenName: "美玲",
        familyName: "陳",
        givenNameLatin: "Mei-Ling",
        familyNameLatin: "Chen",
        email,
        phoneCountry: "TW",
        phone: "0912 345 678",
        specialRequests: "",
        marketingEmailConsent: false,
        acceptTerms: true,
      },
      "zh-TW",
    );

  it.each([
    ["action_required", 3],
    ["declined", 4],
    ["timeout", 5],
    ["retryable_error", 6],
  ] as const)(
    "reads a pending booking (%s) as TheHotel answers it, without a provider call",
    async (outcome, night) => {
      const { stay, ratePlanId } = await flexiblePlan(seed.plan.open[night]);
      const hold = await createHold(deps, { ratePlanId, stay, occupancy: couple, clientKey: null });
      const payments = createFakePaymentPort({ clock: deps.clock });
      payments.queue("authorize", outcome as FakeOutcome);
      const result = await placeBooking(
        { ...deps, payments },
        { holdId: hold.id, guest: guestOf(`${outcome}@example.com`), payment: { method: "alipay" }, acceptTerms: true },
      );
      const calls = payments.calls.length;
      const view = await findBooking(deps, result.booking.id);
      if (!view) throw new Error("booking not found");
      expect((await findBookingOfHold(deps, hold.id))?.id).toBe(view.id);
      // What POST /bookings answered (its public result, as JSON carries it, without the guest's names and the
      // reference) is what the page reads back.
      const { guest: _guest, reference: _reference, ...booking } = toPublicBookingView(result.booking);
      const answered = JSON.parse(JSON.stringify({ ...result, booking }));
      expect(pendingAnswer(view, deps.settings.maxPaymentDeclines)).toEqual({ kind: "result", result: answered });
      expect(JSON.stringify(answered)).not.toMatch(/陳|美玲|Chen|Mei-Ling/);
      // Only a declined booking is answered without TheHotel: there a re-check would start a new attempt.
      expect(declinedAnswer(view, deps.settings.maxPaymentDeclines)).toEqual(outcome === "declined" ? answered : null);
      expect(payments.calls).toHaveLength(calls);
    },
  );

  it("reads a payment still in flight as PAYMENT_IN_PROGRESS", async () => {
    const { stay, ratePlanId } = await flexiblePlan(seed.plan.open[7]);
    const hold = await createHold(deps, { ratePlanId, stay, occupancy: couple, clientKey: null });
    const payments = createFakePaymentPort({ clock: deps.clock });
    const release = payments.pause("authorize");
    const placing = placeBooking(
      { ...deps, payments },
      { holdId: hold.id, guest: guestOf("inflight@example.com"), payment: { method: "card" }, acceptTerms: true },
    );
    await expect.poll(() => payments.calls.length).toBeGreaterThan(0);
    const row = await database().db.orm.public.Booking.where({ holdId: hold.id }).select("id").first();
    const view = await findBooking(deps, row?.id);
    if (!view) throw new Error("booking not found");
    expect(pendingAnswer(view, deps.settings.maxPaymentDeclines)).toEqual({
      kind: "error",
      code: "PAYMENT_IN_PROGRESS",
      details: { bookingId: view.id },
    });
    release();
    expect((await placing).outcome).toBe("confirmed");
  });

  it("after a booking, opens its confirmation only for the browser that holds the hold", async () => {
    const { stay, ratePlanId } = await flexiblePlan(seed.plan.open[2]);
    const hold = await createHold(deps, { ratePlanId, stay, occupancy: couple, clientKey: null });
    const guest = guestOf("meiling@example.com");
    const result = await placeBooking(
      { ...deps, payments: createFakePaymentPort({ clock: deps.clock }) },
      { holdId: hold.id, guest, payment: { method: "card", token: "tok_mock_test" }, acceptTerms: true },
    );
    expect(result.outcome).toBe("confirmed");

    const booking = await findBooking(deps, result.booking.id);
    if (!booking) throw new Error("booking not found");
    expect(declinedAnswer(booking, deps.settings.maxPaymentDeclines)).toBeNull();
    expect(wireBooking(booking)).not.toHaveProperty("guest");
    const after = await findHold(deps, hold.id);
    expect(holdPageState(after, null, now())).toEqual({ kind: "used" });
    expect(holdPageState(after, booking, now())).toEqual({ kind: "confirmed", bookingId: booking.id });
    expect(returnPageState(booking, [hold.id])).toEqual({ kind: "confirmed", bookingId: booking.id });
    expect(returnPageState(booking, [])).toEqual({ kind: "check_email" });

    // The confirmation renders the public view: no contact details, the policy text in the guest's language.
    const view = toPublicBookingView(booking);
    expect(JSON.stringify(view)).not.toContain("meiling@example.com");
    expect(JSON.stringify(view)).not.toContain("+886");
    expect(view.policy.locale).toBe("zh-TW");
    expect(view.policy.text).toBe(renderPolicyText(view.policy.snapshot, "zh-TW"));
    expect(after?.quote.totalYen).toBe(view.quote.totalYen);
  });
});
