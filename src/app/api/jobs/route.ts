import { isScheduledRequest } from "@/server/cron-auth";
import { runScheduledJobs } from "@/server/jobs";

export const dynamic = "force-dynamic";

// The Vercel Schedule in vercel.json posts here every 15 minutes.
export async function POST(request: Request): Promise<Response> {
  if (!isScheduledRequest(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json(
      { error: { code: "UNAUTHORIZED" } },
      { status: 401, headers: { "cache-control": "no-store" } },
    );
  }
  const result = await runScheduledJobs();
  const failed = Object.values(result).some((outcome) => "error" in outcome);
  return Response.json({ data: result }, { status: failed ? 500 : 200, headers: { "cache-control": "no-store" } });
}
