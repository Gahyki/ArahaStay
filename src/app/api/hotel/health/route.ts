import { createHealthHandler } from "@gahyki/thehotel/http";
import { logApiError } from "@/server/error-log";
import { hotel } from "@/server/hotel";

export const dynamic = "force-dynamic";

const health = createHealthHandler(hotel, { onError: logApiError });

// Answers from the database through TheHotel's contract. Takes precedence over the catch-all route. `holdCap`
// says whether the per-client hold cap is on: false on a deployment means VERCEL never reached the runtime.
export async function GET(request: Request): Promise<Response> {
  const response = await health(request);
  if (!response.ok) return response;
  const { data } = (await response.json()) as { data: Record<string, unknown> };
  const holdCap = hotel.settings.clientIpHeader !== null;
  return Response.json({ data: { ...data, holdCap } }, { headers: { "cache-control": "no-store" } });
}
