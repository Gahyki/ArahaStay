"use server";

import { type IsoDate, isHotelError } from "@gahyki/thehotel";
import {
  getInventoryCalendar,
  listPropertiesForAdmin,
  type SetInventoryInput,
  setInventory,
  type VerifiedAdmin,
} from "@gahyki/thehotel/admin";
import {
  cancelBooking,
  checkInBooking,
  checkOutBooking,
  markNoShow,
  previewCancellation,
} from "@gahyki/thehotel/booking";
import { addDays, compareIsoDates, isIsoDate, nightsBetween } from "@gahyki/thehotel/dates";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { requireAdminOrNotFound } from "@/lib/admin-access/require";
import { isId } from "@/lib/ids";
import { paymentsFor } from "@/payments";
import { hotel } from "@/server/hotel";
import { settleBooking } from "@/server/jobs";

// Every action runs the admin guard first, then TheHotel's service, then settles the booking after the response
// (payments, then the email the change queued). Results and refusals come back as query parameters: a HotelError
// code, or an admin code of its own (params.ts) where TheHotel's guest-facing text would mislead staff.

// TheHotel's limits: setInventory takes up to 731 nights and 10,000 rooms a night; its calendar reads 366 nights.
const MAX_SET_NIGHTS = 731;
const MAX_ROOMS = 10_000;
const CALENDAR_NIGHTS = 366;

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
};

function target(form: FormData): { locale: string; bookingId: string } {
  const locale = text(form, "locale");
  const bookingId = text(form, "bookingId");
  return { locale: hasLocale(routing.locales, locale) ? locale : routing.defaultLocale, bookingId };
}

/** The HotelError's code for the page to translate; anything else is a real failure and throws. */
async function attempt(run: () => Promise<unknown>): Promise<string | null> {
  try {
    await run();
    return null;
  } catch (error) {
    if (isHotelError(error) && error.code !== "INTERNAL") return error.code;
    throw error;
  }
}

type StaffMove = (admin: VerifiedAdmin, bookingId: string) => Promise<unknown>;

/** `done` names the notice the booking page shows after it; read once `run` finished. */
async function move(form: FormData, run: StaffMove, done: string | (() => string)): Promise<never> {
  const admin = await requireAdminOrNotFound();
  const { locale, bookingId } = target(form);
  const page = `/${locale}/admin/bookings/${bookingId}`;
  if (!isId(bookingId)) redirect(`/${locale}/admin`);
  const error = await attempt(() => run(admin, bookingId));
  if (!error) after(() => settleBooking(bookingId));
  // TheHotel's PAYMENT_IN_PROGRESS text speaks to the guest who is paying.
  const code = error === "PAYMENT_IN_PROGRESS" ? "paymentBusy" : error;
  redirect(code ? `${page}?error=${code}` : `${page}?done=${typeof done === "string" ? done : done()}`);
}

export async function checkInAction(form: FormData) {
  await move(form, (admin, bookingId) => checkInBooking(hotel, admin, bookingId), "checked_in");
}

export async function checkOutAction(form: FormData) {
  await move(form, (admin, bookingId) => checkOutBooking(hotel, admin, bookingId), "checked_out");
}

export async function noShowAction(form: FormData) {
  await move(form, (admin, bookingId) => markNoShow(hotel, admin, bookingId), "no_show");
}

/** Cancels only at the fee and refund staff confirmed; when a policy window has passed since, they look again. */
export async function cancelBookingAction(form: FormData) {
  let done = "cancelled";
  await move(
    form,
    async (admin, bookingId) => {
      const now = await previewCancellation(hotel, bookingId);
      if (String(now.feeYen) !== text(form, "feeYen") || String(now.refundYen) !== text(form, "refundYen")) {
        redirect(`/${target(form).locale}/admin/bookings/${bookingId}/cancel?changed=1`);
      }
      const { booking } = await cancelBooking(
        { ...hotel, payments: paymentsFor(null) },
        { bookingId, admin, reason: text(form, "reason") || null },
      );
      // TheHotel emails a cancellation only to a guest whose booking was confirmed, never to an erased one.
      if (!booking.confirmedAt || !booking.guest.email) done = "cancelled_no_email";
    },
    () => done,
  );
}

/** The first night a room type has more rooms held or booked than `total`, read before anything is written. */
async function firstShortNight(
  admin: VerifiedAdmin,
  roomTypeIds: string[],
  range: { from: IsoDate; to: IsoDate },
  total: number,
): Promise<{ roomTypeId: string; date: IsoDate } | null> {
  for (const roomTypeId of roomTypeIds) {
    for (let from = range.from; compareIsoDates(from, range.to) < 0; from = addDays(from, CALENDAR_NIGHTS)) {
      const end = addDays(from, CALENDAR_NIGHTS);
      const to = compareIsoDates(end, range.to) < 0 ? end : range.to;
      const days = await getInventoryCalendar(hotel, admin, { roomTypeId, from, to });
      const short = days.find((day) => day.heldRooms + day.bookedRooms > total);
      if (short) return { roomTypeId, date: short.date };
    }
  }
  return null;
}

export async function setInventoryAction(form: FormData) {
  const admin = await requireAdminOrNotFound();
  const { locale } = target(form);
  const propertyId = text(form, "propertyId");
  const roomTypeId = text(form, "roomTypeId");
  const from = text(form, "from");
  const last = text(form, "last");
  const total = text(form, "total");
  const sales = text(form, "sales");
  const back = new URLSearchParams({ property: propertyId, roomType: roomTypeId, month: text(form, "month") });
  const page = (result: Record<string, string>) =>
    `/${locale}/admin/inventory?${new URLSearchParams([...back, ...Object.entries(result)])}`;

  if (!isIsoDate(from) || !isIsoDate(last)) redirect(page({ error: "DATE_INVALID" }));
  if (compareIsoDates(last, from) < 0) redirect(page({ error: "lastBeforeFirst" }));
  const to = addDays(last, 1);
  if (nightsBetween(from, to) > MAX_SET_NIGHTS) redirect(page({ error: "tooManyNights" }));
  if (total !== "" && !(/^\d{1,5}$/.test(total) && Number(total) <= MAX_ROOMS)) {
    redirect(page({ error: "totalOutOfRange" }));
  }
  if (total === "" && sales !== "stop" && sales !== "open") redirect(page({ error: "nothing" }));

  const change: Omit<SetInventoryInput, "roomTypeId"> = {
    from,
    to,
    ...(total === "" ? {} : { total: Number(total) }),
    ...(sales === "stop" ? { stopSell: true } : sales === "open" ? { stopSell: false } : {}),
  };
  const property = (await listPropertiesForAdmin(hotel, admin)).find((row) => row.id === propertyId);
  const roomTypeIds =
    text(form, "every") === "1" && property ? property.roomTypes.map((room) => room.id) : [roomTypeId];
  // Each setInventory call is its own transaction, so a refusal is looked for before the first write.
  const short = change.total === undefined ? null : await firstShortNight(admin, roomTypeIds, change, change.total);
  if (short) redirect(page({ error: "belowAllocated", refusedRoomType: short.roomTypeId, night: short.date }));
  // A hold placed after that look can still refuse a later room type; staff then see which ones were saved.
  const saved: string[] = [];
  const error = await attempt(async () => {
    for (const id of roomTypeIds) {
      await setInventory(hotel, admin, { roomTypeId: id, ...change });
      saved.push(id);
    }
  });
  if (!error) redirect(page({ saved: String(nightsBetween(from, to)) }));
  redirect(page(saved.length > 0 ? { error, savedFor: saved.join(",") } : { error }));
}
