import { createHealthHandler } from "@gahyki/thehotel/http";
import { hotel } from "@/server/hotel";

export const dynamic = "force-dynamic";

// Answers from the database through TheHotel's contract. Takes precedence over the catch-all route.
export const GET = createHealthHandler(hotel);
