import { createHotelDeps, type HotelDeps, type IsoDate } from "@gahyki/thehotel";
import { placeBooking, retryPayment, toPublicBookingView } from "@gahyki/thehotel/booking";
import { freeCancellationDeadline } from "@gahyki/thehotel/cancellation";
import { localToInstant } from "@gahyki/thehotel/dates";
import { renderPolicyText } from "@gahyki/thehotel/i18n";
import { createHold, releaseHold } from "@gahyki/thehotel/inventory";
import { getPropertyDetail } from "@gahyki/thehotel/search";
import { createFakePaymentPort, createTestClock, expireHoldNow, type FakeOutcome } from "@gahyki/thehotel/testing";
import { describeDb } from "@gahyki/thehotel/testing/vitest";
import { beforeAll, expect, it } from "vitest";
import { toGuestInput } from "@/components/booking/guest-form";
import { reviewLines } from "@/components/booking/review-lines";
import { hotelI18n, SITE_TIME_ZONE } from "@/i18n/hotel";
import { formatZonedDateTime } from "@/lib/hotel-time";
import { totalOf } from "@/lib/price";
import { buildSeed } from "@/seed/build";
import { SLUGS } from "@/seed/plan";
import { writeSeed } from "@/seed/write";
import { pendingAnswer, wireBooking } from "@/server/booking-answers";
import { findBooking, findBookingOfHold, findHold, findHoldIdOfBooking, findPaymentDeadline } from "@/server/load";
import { SITE_SETTINGS } from "@/server/settings";
import { holdPageState, returnPageState } from "./state";

const TODAY = "2026-12-30" as IsoDate;
const seed = buildSeed(TODAY);
const couple = { adults: 2, children: 0, rooms: 1 };

describeDb("the booking pages' reads", (database) => {
  let deps: HotelDeps;
  const now = () => deps.clock.now();

  const flexiblePlan = async (stay = seed.plan.open[0]) => {
    if (!stay) throw new Error("no open night");
    const detail = await getPropertyDetail(deps, { slug: SLUGS.arahaStay }, { stay, occupancy: couple });
    const offer = detail.offers?.find((room) => room.tier.rank === 0);
    const plan = offer?.ratePlans.find((ratePlan) => ratePlan.refundable);
    if (!plan) throw new Error("no refundable plan in the top tier");
    return { stay, ratePlanId: plan.ratePlanId };
  };

  beforeAll(async () => {
    await writeSeed(database().db, seed);
    const clock = createTestClock(localToInstant(TODAY, "09:00", SITE_TIME_ZONE));
    deps = createHotelDeps({ db: database().db, clock, settings: SITE_SETTINGS });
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

  it("opens step 3 for a fresh hold and shows its review lines, policy and the deadline in Japan time", async () => {
    const { stay, ratePlanId } = await flexiblePlan();
    const created = await createHold(deps, { ratePlanId, stay, occupancy: couple, clientKey: null });
    const hold = await findHold(deps, created.id);
    if (!hold) throw new Error("hold not found");
    expect(holdPageState(hold, null, now(), true)).toEqual({ kind: "open", bookingId: null });
    // The building's prices include the consumption tax: the rooms add up to the total, the tax line is part of it.
    const lines = reviewLines(hold.quote);
    expect(lines.filter((line) => line.kind !== "tax").reduce((sum, line) => sum + line.amount, 0)).toBe(
      hold.quote.total,
    );
    expect(lines.at(-1)).toMatchObject({ kind: "tax", included: true, name: { ja: "消費税" } });
    expect(hold.quote).toMatchObject({ currency: "JPY", taxIncluded: true, taxBasisPoints: 1000 });

    // Araha Stay: free until 00:00 in Japan on the 14th day before check-in, 351 hours before the 15:00 check-in.
    const deadline = freeCancellationDeadline(hold.policy);
    expect(deadline?.getTime()).toBe(localToInstant(stay.checkIn, "15:00", SITE_TIME_ZONE).getTime() - 351 * 3_600_000);
    const ja = renderPolicyText(hold.policy, "ja", hotelI18n);
    expect(ja).toContain(
      `${formatZonedDateTime(deadline as Date, SITE_TIME_ZONE, "ja")}より前であれば、無料でキャンセルできます。`,
    );
    expect(ja).toMatch(/\(.\) 00:00 日本時間より前であれば、無料/);
    expect(ja).toContain("時刻はすべて日本時間（JST）です。");
    expect(renderPolicyText(hold.policy, "en", hotelI18n)).toContain("All times are Japan Standard Time (JST).");
  });

  it("shows the expired panel once the hold runs out or is given back", async () => {
    const { stay, ratePlanId } = await flexiblePlan(seed.plan.open[1]);
    const expiring = await createHold(deps, { ratePlanId, stay, occupancy: couple, clientKey: null });
    await expireHoldNow(database().db, expiring.id, now());
    expect(holdPageState(await findHold(deps, expiring.id), null, now(), true)).toEqual({ kind: "expired" });

    const released = await createHold(deps, { ratePlanId, stay, occupancy: couple, clientKey: null });
    await releaseHold(deps, released.id, "guest_abandoned");
    expect(holdPageState(await findHold(deps, released.id), null, now(), true)).toEqual({ kind: "expired" });
  });

  it("sends the guest back to choose again once the price moved, before and after POST /bookings", async () => {
    const { stay, ratePlanId } = await flexiblePlan(seed.plan.open[8]);
    const created = await createHold(deps, { ratePlanId, stay, occupancy: couple, clientKey: null });
    const quoted = (await findHold(deps, created.id))?.quote.total ?? 0;
    // The seed may already price this night (off or top season): put its own rate back afterwards.
    const rates = database().db.orm.public.RateDay;
    const night = { ratePlanId, date: stay.checkIn };
    const seeded = await rates.where(night).select("nightlyRate").first();
    await rates.where(night).deleteAndCount();
    await rates.createAndCount([{ ...night, nightlyRate: 99_000 }]);
    try {
      const moved = await findHold(deps, created.id);
      const total = moved?.quote.total ?? 0;
      expect(total).not.toBe(quoted);
      const shown = { amount: total, currency: "JPY" };
      expect(holdPageState(moved, null, now(), true)).toEqual({
        kind: "price_changed",
        total: shown,
        holdId: created.id,
      });
      await expect(
        placeBooking(
          { ...deps, payments: createFakePaymentPort({ clock: deps.clock }) },
          { holdId: created.id, guest: guestOf("moved@example.com"), payment: { method: "card" }, acceptTerms: true },
        ),
      ).rejects.toMatchObject({ code: "PRICE_CHANGED", details: { quotedTotal: quoted, total, currency: "JPY" } });
      const refused = await findHold(deps, created.id);
      expect(refused).toMatchObject({ status: "released", releaseReason: "price_changed" });
      expect(holdPageState(refused, null, now(), true)).toEqual({ kind: "price_changed", total: shown, holdId: null });
    } finally {
      await rates.where(night).deleteAndCount();
      if (seeded) await rates.createAndCount([{ ...night, nightlyRate: seeded.nightlyRate }]);
    }
  });

  it("knows the hold of a booking, for TheHotel's guest access", async () => {
    const { stay, ratePlanId } = await flexiblePlan(seed.plan.open[9]);
    const hold = await createHold(deps, { ratePlanId, stay, occupancy: couple, clientKey: null });
    const placed = await placeBooking(
      { ...deps, payments: createFakePaymentPort({ clock: deps.clock }) },
      { holdId: hold.id, guest: guestOf("access@example.com"), payment: { method: "card" }, acceptTerms: true },
    );
    expect(await findHoldIdOfBooking(deps, placed.booking.id)).toBe(hold.id);
    expect(await findHoldIdOfBooking(deps, hold.id)).toBeNull();
    expect(await findHoldIdOfBooking(deps, "x'; drop table")).toBeNull();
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
      const deadline = await findPaymentDeadline(deps, view.id);
      if (!deadline) throw new Error("booking has no payment deadline");
      expect(pendingAnswer(view, deadline, deps.settings)).toEqual({ kind: "result", result: answered });
      expect(JSON.stringify(answered)).not.toMatch(/陳|美玲|Chen|Mei-Ling/);
      if (outcome === "declined") {
        // A re-check (no payment) of a declined booking: TheHotel answers the decline and starts no attempt.
        const again = await retryPayment({ ...deps, payments }, { bookingId: view.id });
        const { guest: _g, reference: _r, ...rechecked } = toPublicBookingView(again.booking);
        expect(JSON.parse(JSON.stringify({ ...again, booking: rechecked }))).toEqual(answered);
      }
      expect(payments.calls).toHaveLength(calls);
    },
  );

  it.each([
    ["declined", "declined", 10],
    ["action_required", "action_required", 11],
    ["timeout", "pending", 12],
    ["retryable_error", "pending", 13],
  ] as const)(
    "reads payBefore after a late retry whose call held the rooms past the deadline's margin (%s)",
    async (fake, outcome, night) => {
      const clock = createTestClock(localToInstant(TODAY, "09:00", SITE_TIME_ZONE));
      const late = createHotelDeps({ db: database().db, clock, settings: SITE_SETTINGS });
      const { stay, ratePlanId } = await flexiblePlan(seed.plan.open[night]);
      const hold = await createHold(late, { ratePlanId, stay, occupancy: couple, clientKey: null });
      const payments = createFakePaymentPort({ clock });
      payments.queue("authorize", "declined", fake);
      const card = (token: string) => ({ method: "card" as const, token });
      const placed = await placeBooking(
        { ...late, payments },
        {
          holdId: hold.id,
          guest: guestOf(`late-${fake}@example.com`),
          payment: card("tok_mock_1"),
          acceptTerms: true,
        },
      );
      // Near the hold's end a retry keeps the rooms paymentGraceSeconds more, past the deadline less the stale limit.
      clock.advance({ minutes: 14 });
      const result = await retryPayment(
        { ...late, payments },
        { bookingId: placed.booking.id, payment: card("tok_mock_2") },
      );
      if (result.outcome !== outcome) throw new Error(result.outcome);
      const deadline = await findPaymentDeadline(late, result.booking.id);
      if (!deadline) throw new Error("booking has no payment deadline");
      const lastSend = deadline.getTime() - late.settings.paymentAttemptStaleSeconds * 1000;
      // A call that may still be in flight keeps the rooms past it; a decline leaves none, so its hold ends there.
      if (outcome === "declined") expect(result.holdExpiresAt.getTime()).toBe(lastSend);
      else expect(result.holdExpiresAt.getTime()).toBeGreaterThan(lastSend);
      // A retry (or a resend) must reach the provider by then; an open action lasts as long as the hold.
      expect(result.payBefore.getTime()).toBe(
        outcome === "action_required" ? result.holdExpiresAt.getTime() : lastSend,
      );
      const view = await findBooking(late, result.booking.id);
      if (!view) throw new Error("booking not found");
      const { guest: _guest, reference: _reference, ...booking } = toPublicBookingView(result.booking);
      expect(pendingAnswer(view, deadline, late.settings)).toEqual({
        kind: "result",
        result: JSON.parse(JSON.stringify({ ...result, booking })),
      });
      if (outcome !== "declined") return;

      // At payBefore, where the countdown ends, the page says the hold has ended and the one-unit room is on sale again.
      const onSale = async () => {
        const detail = await getPropertyDetail(late, { slug: SLUGS.arahaStay }, { stay, occupancy: couple });
        return Boolean(detail.offers?.some((room) => room.ratePlans.some((plan) => plan.ratePlanId === ratePlanId)));
      };
      clock.set(new Date(lastSend - 1000));
      expect(holdPageState(await findHold(late, hold.id), view, clock.now(), true)).toEqual({
        kind: "open",
        bookingId: view.id,
      });
      expect(await onSale()).toBe(false);
      clock.set(new Date(lastSend));
      expect(holdPageState(await findHold(late, hold.id), view, clock.now(), true)).toEqual({ kind: "expired" });
      expect(await onSale()).toBe(true);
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
    expect(pendingAnswer(view, new Date(0), deps.settings)).toEqual({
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
    expect(wireBooking(booking)).not.toHaveProperty("guest");
    const after = await findHold(deps, hold.id);
    expect(holdPageState(after, null, now(), true)).toEqual({ kind: "used" });
    expect(holdPageState(after, booking, now(), true)).toEqual({ kind: "confirmed", bookingId: booking.id });
    expect(returnPageState(booking, [hold.id])).toEqual({ kind: "confirmed", bookingId: booking.id });
    expect(returnPageState(booking, [])).toEqual({ kind: "check_email" });

    // The confirmation renders the public view: no contact details, the policy text in the guest's language.
    const view = toPublicBookingView(booking);
    expect(JSON.stringify(view)).not.toContain("meiling@example.com");
    expect(JSON.stringify(view)).not.toContain("+886");
    expect(view.policy.locale).toBe("zh-TW");
    expect(view.policy.text).toBe(renderPolicyText(view.policy.snapshot, "zh-TW", hotelI18n));
    expect(after && totalOf(after.quote)).toEqual(totalOf(view.quote));
  });
});
