import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHotelDeps, type HotelDeps, type Stay } from "@gahyki/thehotel";
import { cancelBooking, placeBooking } from "@gahyki/thehotel/booking";
import { addDays, todayInHotelZone } from "@gahyki/thehotel/dates";
import { createHold } from "@gahyki/thehotel/inventory";
import { deliverPendingMessages } from "@gahyki/thehotel/outbox";
import { getPropertyDetail } from "@gahyki/thehotel/search";
import { createTestAdmin, createTestClock, seedDemoData } from "@gahyki/thehotel/testing";
import { describeDb } from "@gahyki/thehotel/testing/vitest";
import { afterAll, beforeAll, expect, it } from "vitest";
import { formatYen } from "@/lib/price";
import { createMockPayments } from "@/payments";
import { renderBookingEmail } from "./render";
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

describeDb("booking emails from TheHotel's outbox", (database) => {
  let deps: HotelDeps;
  beforeAll(async () => {
    const clock = createTestClock("2027-03-01T01:00:00.000Z");
    const seed = await seedDemoData(database().db, { clock });
    deps = createHotelDeps({ db: database().db, clock });
    const today = todayInHotelZone(clock.now());
    const stay: Stay = { checkIn: addDays(today, 60), checkOut: addDays(today, 62) };
    const occupancy = { adults: 2, children: 1, rooms: 1 };
    const detail = await getPropertyDetail(
      deps,
      { slug: seed.properties[0]?.property.slug ?? "" },
      { stay, occupancy },
    );
    const ratePlanId = detail.offers?.[0]?.ratePlans.find((plan) => plan.refundable)?.ratePlanId ?? "";
    const hold = await createHold(deps, { ratePlanId, stay, occupancy, clientKey: null });
    const payments = createMockPayments({ request: null, env: {}, sleep: async () => {} });
    const placed = await placeBooking(
      { ...deps, payments },
      {
        holdId: hold.id,
        guest: {
          givenName: "지우",
          familyName: "박",
          givenNameLatin: "Jiwoo",
          familyNameLatin: "Park",
          email: "park.jiwoo@example.com",
          phone: "+821023456789",
          locale: "ko",
        },
        payment: { method: "card", token: "tok_mock" },
        acceptTerms: true,
      },
    );
    expect(placed.outcome).toBe("confirmed");
    const delivery = {
      ...deps,
      render: renderBookingEmail,
      transport: fileTransport(mailDir, "Araha Stay <bookings@example.com>"),
    };
    expect(await deliverPendingMessages(delivery)).toMatchObject({ sent: 1, failed: 0 });
    await cancelBooking({ ...deps, payments }, { bookingId: placed.booking.id, admin: await createTestAdmin() });
    expect(await deliverPendingMessages(delivery)).toMatchObject({ sent: 1, failed: 0 });
  });

  it("sends the confirmation, then the cancellation, both in the guest's language", () => {
    const sent = mailbox().sort((a, b) => a.sentAt.localeCompare(b.sentAt));
    expect(sent.map((email) => [email.kind, email.locale, email.to])).toEqual([
      ["booking_confirmation", "ko", "park.jiwoo@example.com"],
      ["booking_cancellation", "ko", "park.jiwoo@example.com"],
    ]);
    const [confirmation, cancellation] = sent;
    expect(confirmation.subject).toBe(`[Araha Stay] 예약이 확정되었습니다 (예약 번호: ${confirmation.reference})`);
    expect(confirmation.text).toContain("박지우님, 안녕하십니까.");
    expect(confirmation.text).toContain("성인 2명, 어린이 1명");
    expect(cancellation.subject).toContain(cancellation.reference);
    expect(cancellation.text).toContain(`취소 수수료: ${formatYen(0, "ko")}`);
    expect(cancellation.text).toMatch(/환불 금액: JP¥[\d,]+/);
  });
});
