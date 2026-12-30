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
  // A job that threw, or payment attempts whose adapter threw (each logged; a later run tries them again).
  const unsettled = "failed" in result.payments && result.payments.failed > 0;
  const failed = unsettled || Object.values(result).some((outcome) => "error" in outcome);
  return Response.json({ data: result }, { status: failed ? 500 : 200, headers: { "cache-control": "no-store" } });
}
