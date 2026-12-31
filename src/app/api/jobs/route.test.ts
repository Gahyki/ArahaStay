import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const runScheduledJobs = vi.hoisted(() => vi.fn());
vi.mock("@/server/jobs", () => ({ runScheduledJobs }));

const { POST } = await import("./route");

const SECRET = "test-only-cron-secret-0123456789";
const post = (authorization?: string) =>
  POST(new Request("http://127.0.0.1/api/jobs", { method: "POST", headers: authorization ? { authorization } : {} }));
const done = { holds: { released: 2 }, payments: { settled: 1, failed: 0 }, messages: { delivered: 3 } };

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", SECRET);
  runScheduledJobs.mockReset().mockResolvedValue(done);
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/jobs", () => {
  it("refuses a request without the cron secret, and runs nothing", async () => {
    for (const authorization of [undefined, "Bearer wrong-secret-0123456789", SECRET, `Basic ${SECRET}`]) {
      const response = await post(authorization);
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: { code: "UNAUTHORIZED" } });
      expect(response.headers.get("cache-control")).toBe("no-store");
    }
    vi.stubEnv("CRON_SECRET", "");
    expect((await post("Bearer ")).status).toBe(401);
    expect(runScheduledJobs).not.toHaveBeenCalled();
  });

  it("runs every job for Vercel's bearer token and answers what they did", async () => {
    const response = await post(`Bearer ${SECRET}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: done });
    expect(runScheduledJobs).toHaveBeenCalledTimes(1);
  });

  it("answers 500 when any job failed, so the run shows as failed", async () => {
    runScheduledJobs.mockResolvedValue({ ...done, payments: { error: "SqlConnectionError" } });
    const response = await post(`Bearer ${SECRET}`);
    expect(response.status).toBe(500);
    expect((await response.json()).data.payments).toEqual({ error: "SqlConnectionError" });
  });

  it("answers 500 when the resolver could not settle a payment attempt", async () => {
    runScheduledJobs.mockResolvedValue({ ...done, payments: { settled: 3, failed: 1 } });
    const response = await post(`Bearer ${SECRET}`);
    expect(response.status).toBe(500);
    expect((await response.json()).data.payments).toEqual({ settled: 3, failed: 1 });
  });
});
