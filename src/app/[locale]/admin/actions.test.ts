import { HotelError, type IsoDate } from "@gahyki/thehotel";
import type { InventoryCalendarDay } from "@gahyki/thehotel/admin";
import { eachNight } from "@gahyki/thehotel/dates";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The Server Actions with TheHotel's services, the guard and Next's redirect replaced: what each form post writes,
// and where it sends staff.

const mocks = vi.hoisted(() => {
  class Redirect extends Error {
    constructor(readonly url: string) {
      super(`redirect ${url}`);
    }
  }
  return {
    Redirect,
    listPropertiesForAdmin: vi.fn(),
    getInventoryCalendar: vi.fn(),
    setInventory: vi.fn(),
    previewCancellation: vi.fn(),
    cancelBooking: vi.fn(),
    after: vi.fn(),
  };
});

vi.mock("@gahyki/thehotel/admin", async (original) => ({
  ...(await original<typeof import("@gahyki/thehotel/admin")>()),
  listPropertiesForAdmin: mocks.listPropertiesForAdmin,
  getInventoryCalendar: mocks.getInventoryCalendar,
  setInventory: mocks.setInventory,
}));
vi.mock("@gahyki/thehotel/booking", async (original) => ({
  ...(await original<typeof import("@gahyki/thehotel/booking")>()),
  previewCancellation: mocks.previewCancellation,
  cancelBooking: mocks.cancelBooking,
}));
vi.mock("@/lib/admin-access/require", () => ({ requireAdminOrNotFound: async () => ({ id: "staff" }) }));
vi.mock("@/server/hotel", () => ({ hotel: {} }));
vi.mock("@/server/jobs", () => ({ settleBooking: vi.fn() }));
vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new mocks.Redirect(url);
  },
}));

const { cancelBookingAction, setInventoryAction } = await import("./actions");

const PROPERTY = "a0000000-0000-4000-8000-000000000001";
const ROOMS = ["r1", "r2", "r3"].map((code, n) => ({ id: `b000000${n}-0000-4000-8000-000000000000`, code }));
const BOOKING = "0b5c6a1e-3f7d-4c2a-9e1b-2d4f6a8c0e12";

/** Where the action sent staff, as the path and its query. */
async function post(action: (form: FormData) => Promise<void>, fields: Record<string, string>) {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  try {
    await action(form);
  } catch (error) {
    if (!(error instanceof mocks.Redirect)) throw error;
    const url = new URL(error.url, "http://site.invalid");
    return { path: url.pathname, query: Object.fromEntries(url.searchParams) };
  }
  throw new Error("the action did not redirect");
}

const inventory = (fields: Record<string, string>) =>
  post(setInventoryAction, {
    locale: "en",
    propertyId: PROPERTY,
    roomTypeId: ROOMS[0]?.id ?? "",
    month: "2027-08",
    from: "2027-08-10",
    last: "2027-08-11",
    total: "",
    sales: "keep",
    ...fields,
  });

type Use = Record<string, number>;

/** A calendar of 3 rooms a night, all free except the rooms held and booked on the given nights. */
function calendar(held: Use = {}, booked: Use = {}) {
  return async (_deps: unknown, _admin: unknown, query: { from: IsoDate; to: IsoDate }) =>
    eachNight({ checkIn: query.from, checkOut: query.to }).map(
      (date): InventoryCalendarDay => ({
        date,
        exists: true,
        total: 3,
        heldRooms: held[date] ?? 0,
        bookedRooms: booked[date] ?? 0,
        available: 3 - (held[date] ?? 0) - (booked[date] ?? 0),
        stopSell: false,
      }),
    );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listPropertiesForAdmin.mockResolvedValue([{ id: PROPERTY, roomTypes: ROOMS }]);
  mocks.getInventoryCalendar.mockImplementation(calendar());
  mocks.setInventory.mockResolvedValue({ createdDays: 0, updatedDays: 2 });
});

describe("setting inventory", () => {
  it.each([
    ["held", [{ "2027-08-11": 1 }, {}]],
    ["booked", [{}, { "2027-08-11": 1 }]],
  ] as const)(
    "for every room type, finds a night with a room %s above the new total before writing any",
    async (_name, use) => {
      mocks.getInventoryCalendar.mockImplementation(async (deps, admin, query) =>
        (query.roomTypeId === ROOMS[2]?.id ? calendar(...use) : calendar())(deps, admin, query),
      );
      const result = await inventory({ total: "0", every: "1" });
      expect(result.query).toMatchObject({
        error: "belowAllocated",
        refusedRoomType: ROOMS[2]?.id,
        night: "2027-08-11",
        roomType: ROOMS[0]?.id,
      });
      expect(mocks.setInventory).not.toHaveBeenCalled();
    },
  );

  it("names the room types it saved when a later one is refused after that look", async () => {
    mocks.setInventory
      .mockResolvedValueOnce({ createdDays: 0, updatedDays: 2 })
      .mockRejectedValueOnce(new HotelError("INVENTORY_BELOW_ALLOCATED", "held meanwhile"));
    const result = await inventory({ total: "1", every: "1" });
    expect(result.query).toMatchObject({ error: "INVENTORY_BELOW_ALLOCATED", savedFor: ROOMS[0]?.id });
    expect(mocks.setInventory).toHaveBeenCalledTimes(2);
  });

  it("writes every room type when no night has more rooms in use than the new total", async () => {
    mocks.getInventoryCalendar.mockImplementation(calendar({ "2027-08-10": 1 }, { "2027-08-10": 1 }));
    const result = await inventory({ total: "2", every: "1" });
    expect(result).toMatchObject({ path: "/en/admin/inventory", query: { saved: "2" } });
    expect(mocks.setInventory.mock.calls.map(([, , input]) => input)).toEqual(
      ROOMS.map((room) => ({ roomTypeId: room.id, from: "2027-08-10", to: "2027-08-12", total: 2 })),
    );
  });

  it("only the chosen room type without the every-room-type box", async () => {
    await inventory({ total: "2" });
    expect(mocks.setInventory.mock.calls.map(([, , input]) => input.roomTypeId)).toEqual([ROOMS[0]?.id]);
  });

  it("a sales change alone cannot go below the rooms in use, so it is not looked up", async () => {
    const result = await inventory({ sales: "stop", every: "1" });
    expect(result.query.saved).toBe("2");
    expect(mocks.getInventoryCalendar).not.toHaveBeenCalled();
    expect(mocks.setInventory).toHaveBeenCalledWith({}, { id: "staff" }, expect.objectContaining({ stopSell: true }));
  });

  it("reads a range longer than the calendar allows in pieces, up to the last night", async () => {
    await inventory({ from: "2027-01-01", last: "2028-06-30", total: "2" });
    expect(mocks.getInventoryCalendar.mock.calls.map(([, , query]) => [query.from, query.to])).toEqual([
      ["2027-01-01", "2028-01-02"],
      ["2028-01-02", "2028-07-01"],
    ]);
  });

  it.each([
    ["the last night before the first", { from: "2027-08-11", last: "2027-08-10", total: "1" }, "lastBeforeFirst"],
    ["more than 731 nights", { from: "2027-01-01", last: "2029-01-01", total: "1" }, "tooManyNights"],
    ["more than 10,000 rooms", { total: "10001" }, "totalOutOfRange"],
    ["a total that is not a number", { total: "2.5" }, "totalOutOfRange"],
    ["a day that does not exist", { from: "2027-02-29", total: "1" }, "DATE_INVALID"],
    ["nothing to change", {}, "nothing"],
  ])("refuses %s with its own code, writing nothing", async (_name, fields, error) => {
    expect((await inventory(fields)).query.error).toBe(error);
    expect(mocks.setInventory).not.toHaveBeenCalled();
  });

  it("takes exactly 731 nights and 10,000 rooms", async () => {
    expect((await inventory({ from: "2027-01-01", last: "2028-12-31", total: "10000" })).query.saved).toBe("731");
  });
});

describe("cancelling a booking", () => {
  const cancelled = (confirmedAt: Date | null, email: string | null) => ({
    booking: { confirmedAt, guest: { email } },
  });
  const preview = { feeYen: 6_930, refundYen: 16_170, freeCancellation: false };
  const cancel = (fields: Record<string, string> = {}) =>
    post(cancelBookingAction, { locale: "ja", bookingId: BOOKING, feeYen: "6930", refundYen: "16170", ...fields });

  beforeEach(() => {
    mocks.previewCancellation.mockResolvedValue(preview);
    mocks.cancelBooking.mockResolvedValue(cancelled(new Date(), "guest@example.com"));
  });

  it("cancels at the fee and refund staff confirmed, then settles the booking", async () => {
    const result = await cancel({ reason: "Guest asked by phone" });
    expect(result).toEqual({ path: `/ja/admin/bookings/${BOOKING}`, query: { done: "cancelled" } });
    expect(mocks.cancelBooking).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ bookingId: BOOKING, reason: "Guest asked by phone" }),
    );
    expect(mocks.after).toHaveBeenCalledTimes(1);
  });

  it("tells staff no email goes out for a booking never confirmed, or a guest erased, as TheHotel sends none", async () => {
    for (const [confirmedAt, email] of [
      [null, "guest@example.com"],
      [new Date(), null],
    ] as const) {
      mocks.cancelBooking.mockResolvedValue(cancelled(confirmedAt, email));
      expect((await cancel()).query).toEqual({ done: "cancelled_no_email" });
    }
  });

  it.each([
    ["fee", { feeYen: "0" }],
    ["refund", { refundYen: "23100" }],
  ])("sends staff back to the preview when the %s changed since it was shown", async (_name, fields) => {
    const result = await cancel(fields);
    expect(result).toEqual({ path: `/ja/admin/bookings/${BOOKING}/cancel`, query: { changed: "1" } });
    expect(mocks.cancelBooking).not.toHaveBeenCalled();
    expect(mocks.after).not.toHaveBeenCalled();
  });

  it("says a payment is still settling in staff's words, not the guest's", async () => {
    mocks.cancelBooking.mockRejectedValue(new HotelError("PAYMENT_IN_PROGRESS", "open attempt"));
    expect((await cancel()).query).toEqual({ error: "paymentBusy" });
  });
});
