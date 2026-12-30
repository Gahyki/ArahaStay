"use server";

import { type IsoDate, isHotelError } from "@gahyki/thehotel";
import {
  listPropertiesForAdmin,
  type SetInventoryInput,
  setInventory,
  type VerifiedAdmin,
} from "@gahyki/thehotel/admin";
import { cancelBooking, checkInBooking, checkOutBooking, markNoShow } from "@gahyki/thehotel/booking";
import { addDays, isIsoDate, nightsBetween } from "@gahyki/thehotel/dates";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { requireAdminOrNotFound } from "@/lib/admin-access/require";
import { paymentsFor } from "@/payments";
import { hotel } from "@/server/hotel";
import { settleBooking } from "@/server/jobs";

// Every action runs the admin guard first, then TheHotel's service, then settles the booking after the response
// (payments, then the email the change queued). Results and refusals come back as query parameters.

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

type StaffMove = (deps: typeof hotel, admin: VerifiedAdmin, bookingId: string) => Promise<unknown>;

async function move(form: FormData, run: StaffMove, done: string): Promise<never> {
  const admin = await requireAdminOrNotFound();
  const { locale, bookingId } = target(form);
  const page = `/${locale}/admin/bookings/${bookingId}`;
  if (!UUID.test(bookingId)) redirect(`/${locale}/admin`);
  const error = await attempt(() => run(hotel, admin, bookingId));
  if (!error) after(() => settleBooking(bookingId));
  redirect(error ? `${page}?error=${error}` : `${page}?done=${done}`);
}

export async function checkInAction(form: FormData) {
  await move(form, checkInBooking, "checked_in");
}

export async function checkOutAction(form: FormData) {
  await move(form, checkOutBooking, "checked_out");
}

export async function noShowAction(form: FormData) {
  await move(form, markNoShow, "no_show");
}

export async function cancelBookingAction(form: FormData) {
  await move(
    form,
    (deps, admin, bookingId) =>
      cancelBooking(
        { ...deps, payments: paymentsFor(null) },
        { bookingId, admin, reason: text(form, "reason") || null },
      ),
    "cancelled",
  );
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

  if (!isIsoDate(from) || !isIsoDate(last) || last < from) redirect(page({ error: "DATE_INVALID" }));
  if (total !== "" && !/^\d{1,5}$/.test(total)) redirect(page({ error: "VALIDATION_FAILED" }));
  if (total === "" && sales !== "stop" && sales !== "open") redirect(page({ error: "nothing" }));

  const to = addDays(last as IsoDate, 1);
  const change: Omit<SetInventoryInput, "roomTypeId"> = {
    from: from as IsoDate,
    to,
    ...(total === "" ? {} : { total: Number(total) }),
    ...(sales === "stop" ? { stopSell: true } : sales === "open" ? { stopSell: false } : {}),
  };
  const property = (await listPropertiesForAdmin(hotel, admin)).find((row) => row.id === propertyId);
  const roomTypeIds =
    text(form, "every") === "1" && property ? property.roomTypes.map((room) => room.id) : [roomTypeId];
  const error = await attempt(async () => {
    for (const id of roomTypeIds) await setInventory(hotel, admin, { roomTypeId: id, ...change });
  });
  redirect(page(error ? { error } : { saved: String(nightsBetween(from as IsoDate, to)) }));
}
