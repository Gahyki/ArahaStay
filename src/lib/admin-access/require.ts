import { requireAdmin, type VerifiedAdmin } from "@gahyki/thehotel/admin";
import { isHotelError } from "@gahyki/thehotel/client";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { adminGuard } from "./guard";

/** First call of every admin page and Server Action. A refused request gets the 404 page, as if admin did not exist. */
export async function requireAdminOrNotFound(): Promise<VerifiedAdmin> {
  try {
    return await requireAdmin(adminGuard, { headers: await headers() });
  } catch (error) {
    if (isHotelError(error) && error.code === "ADMIN_ACCESS_DENIED") notFound();
    throw error;
  }
}
