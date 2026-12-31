import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHotelDb, createHotelDeps, type HotelDeps, type Stay } from "@gahyki/thehotel";
import { cancelBooking, placeBooking } from "@gahyki/thehotel/booking";
import { addDays, todayInZone } from "@gahyki/thehotel/dates";
import { createHold } from "@gahyki/thehotel/inventory";
import { deliverPendingMessages, type OutboundMessageView } from "@gahyki/thehotel/outbox";
import { getPropertyDetail } from "@gahyki/thehotel/search";
import { createTestAdmin, createTestClock } from "@gahyki/thehotel/testing";
import { describeDb } from "@gahyki/thehotel/testing/vitest";
import { afterAll, beforeAll, expect, it } from "vitest";
import { SITE_TIME_ZONE } from "@/i18n/hotel";
import { formatPrice } from "@/lib/price";
import { createMockPayments } from "@/payments";
import { buildSeed } from "@/seed/build";
import { SLUGS } from "@/seed/plan";
import { writeSeed } from "@/seed/write";
import { SITE_SETTINGS } from "@/server/settings";
import { emailExtras } from "./extras";
import { bookingEmailRenderer } from "./render";
import { fileTransport } from "./transport";

const mailDir = mkdtempSync(join(tmpdir(), "mail-delivery-"));
afterAll(() => rmSync(mailDir, { recursive: true, force: true }));

function mailbox() {
  return readdirSync(mailDir)
    .filter((file) => file.endsWith(".json"))
    .map((file) => {
      const record = JSON.parse(readFileSync(join(mailDir, file), "utf8"));
      return { ...record, text: readFileSync(join(mailDir, file.replace(/\.json$/, ".txt")), "utf8") };
    });
}

const ADDRESS =
  "〒904-0117 沖縄県中頭郡北谷町北前1丁目12-1\n1-12-1 Kitamae, Chatan, Nakagami District, Okinawa 904-0117";

describeDb("booking emails from TheHotel's outbox", (database) => {
  const clock = createTestClock("2027-03-01T01:00:00.000Z");
  const today = todayInZone(clock.now(), SITE_TIME_ZONE);
  const seed = buildSeed(today);
  const occupancy = { adults: 2, children: 1, rooms: 1 };
  const payments = createMockPayments({ request: null, env: {}, sleep: async () => {} });
  let deps: HotelDeps;
  let delivery: Parameters<typeof deliverPendingMessages>[0];
  const book = async (stay: Stay, guest: Parameters<typeof placeBooking>[1]["guest"]) => {
    const detail = await getPropertyDetail(deps, { slug: SLUGS.arahaStay }, { stay, occupancy });
    const ratePlanId = detail.offers?.[0]?.ratePlans.find((plan) => plan.refundable)?.ratePlanId ?? "";
    const hold = await createHold(deps, { ratePlanId, stay, occupancy, clientKey: null });
    const placed = await placeBooking(
      { ...deps, payments },
      { holdId: hold.id, guest, payment: { method: "card", token: "tok_mock" }, acceptTerms: true },
    );
    expect(placed.outcome).toBe("confirmed");
    return placed.booking;
  };

  beforeAll(async () => {
    await writeSeed(database().db, seed);
    deps = createHotelDeps({ db: database().db, clock, settings: SITE_SETTINGS });
    delivery = {
      ...deps,
      render: bookingEmailRenderer(deps),
      transport: fileTransport(mailDir, "Araha Stay <bookings@example.com>"),
    };
    const booking = await book(seed.plan.open[0] as Stay, {
      givenName: "지우",
      familyName: "박",
      givenNameLatin: "Jiwoo",
      familyNameLatin: "Park",
      email: "park.jiwoo@example.com",
      phone: "+821023456789",
      locale: "ko",
    });
    expect(await deliverPendingMessages(delivery)).toMatchObject({ sent: 1, failed: 0 });
    await cancelBooking({ ...deps, payments }, { bookingId: booking.id, admin: await createTestAdmin() });
    expect(await deliverPendingMessages(delivery)).toMatchObject({ sent: 1, failed: 0 });
    // Tonight, well inside the 14 days: free cancellation had ended before the booking.
    await book(
      { checkIn: today, checkOut: addDays(today, 1) },
      {
        givenName: "Emma",
        familyName: "Brown",
        email: "emma.brown@example.com",
        phone: "+61412345678",
        locale: "en",
      },
    );
    expect(await deliverPendingMessages(delivery)).toMatchObject({ sent: 1, failed: 0 });
  });

  it("sends the confirmation, then the cancellation, both in the guest's language", () => {
    const sent = mailbox()
      .filter((email) => email.locale === "ko")
      .sort((a, b) => a.sentAt.localeCompare(b.sentAt));
    expect(sent.map((email) => [email.kind, email.locale, email.to])).toEqual([
      ["booking_confirmation", "ko", "park.jiwoo@example.com"],
      ["booking_cancellation", "ko", "park.jiwoo@example.com"],
    ]);
    const [confirmation, cancellation] = sent;
    expect(confirmation.subject).toBe(`[Araha Stay] 예약이 확정되었습니다 (예약 번호: ${confirmation.reference})`);
    expect(confirmation.text).toContain("박지우 님, 안녕하세요.");
    expect(confirmation.text).toContain("성인 2명, 어린이 1명");
    // The address as the building's page gives it: the Japanese form to show a taxi driver, then the Latin one.
    expect(confirmation.text).toContain(`\n주소: ${ADDRESS}\n`);
    // Booked 100 days ahead: cancelling was free then, so the stored policy says it all.
    expect(confirmation.text).not.toContain("무료 취소 기한");
    expect(confirmation.text).toContain("소비세 포함");
    expect(confirmation.text).toContain("일본 시간");
    expect(cancellation.subject).toContain(cancellation.reference);
    expect(cancellation.text).toContain(`취소 수수료: ${formatPrice(0, "JPY", "ko")}`);
    expect(cancellation.text).toMatch(/환불 금액: JP¥[\d,]+/);
  });

  it("says above the policy when free cancellation had already ended before the guest booked", () => {
    const [email] = mailbox().filter((entry) => entry.locale === "en");
    expect(email?.text).toContain(`\nAddress: ${ADDRESS}\n`);
    expect(email?.text).toMatch(
      /\nCancellation policy\nFree cancellation had already ended when you booked: it ended on \w{3}, \w{3} \d+, 2027, 00:00 JST\.\n/,
    );
  });

  it("retries when the database fails at send time; sends without extras once the building is unlisted", async () => {
    const booking = await book(seed.plan.open[1] as Stay, {
      givenName: "Mia",
      familyName: "Wong",
      email: "mia.wong@example.com",
      phone: "+85291234567",
      locale: "zh-TW",
    });
    const sentToMia = () => mailbox().filter((email) => email.to === "mia.wong@example.com");
    // Nothing listens on port 1: the renderer's reads fail as with a database out of reach.
    const unreachable = createHotelDb({ url: "postgres://arahastay@127.0.0.1:1/arahastay" });
    const claimed: OutboundMessageView[] = [];
    try {
      const failing = bookingEmailRenderer({ ...deps, db: unreachable });
      const render = (message: OutboundMessageView) => {
        claimed.push(message);
        return failing(message);
      };
      expect(await deliverPendingMessages({ ...delivery, render })).toMatchObject({ sent: 0, retried: 1 });
    } finally {
      await unreachable.close();
    }
    expect(sentToMia()).toEqual([]);
    const [message] = claimed;
    if (!message) throw new Error("no message claimed");
    expect(await emailExtras(deps, { ...message, bookingId: "00000000-0000-4000-8000-000000000000" })).toBeNull();

    // The building is no longer listed when the retry comes: TheHotel's own one-line address, nothing else read.
    const property = database().db.orm.public.Property.where({ id: booking.propertyId });
    await property.updateAndCount({ active: false });
    try {
      clock.advance({ minutes: 5 });
      expect(await deliverPendingMessages(delivery)).toMatchObject({ sent: 1, failed: 0 });
    } finally {
      await property.updateAndCount({ active: true });
    }
    const [email] = sentToMia();
    expect(email?.text).toContain("\n地址：〒904-0117 沖縄県中頭郡北谷町北前1丁目12-1\n");
    expect(email?.text).not.toContain("Kitamae");
  });
});
