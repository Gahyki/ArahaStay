import { beforeEach, describe, expect, it, vi } from "vitest";

const hotel = vi.hoisted(() => ({
  db: { orm: { public: { Property: { aggregate: vi.fn() } } } },
  clock: { now: () => new Date("2027-01-20T00:00:00.000Z") },
  settings: { clientIpHeader: null as string | null },
}));
vi.mock("@/server/hotel", () => ({ hotel }));

const { GET } = await import("./route");
const get = () => GET(new Request("http://127.0.0.1/api/hotel/health"));

beforeEach(() => {
  hotel.db.orm.public.Property.aggregate.mockReset().mockResolvedValue({ properties: 3 });
});

describe("GET /api/hotel/health", () => {
  it("says whether the per-client hold cap is on", async () => {
    hotel.settings.clientIpHeader = "x-real-ip";
    const on = await get();
    expect(on.status).toBe(200);
    expect(on.headers.get("cache-control")).toBe("no-store");
    expect(await on.json()).toEqual({
      data: { ok: true, properties: 3, checkedAt: "2027-01-20T00:00:00.000Z", holdCap: true },
    });
    hotel.settings.clientIpHeader = null;
    expect((await (await get()).json()).data.holdCap).toBe(false);
  });

  it("passes a database failure through as TheHotel answers it, and logs which error it was", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    hotel.db.orm.public.Property.aggregate.mockRejectedValue(new TypeError("connection refused"));
    const response = await get();
    expect(response.status).toBe(500);
    expect((await response.json()).error.code).toBe("INTERNAL");
    expect(log.mock.calls.map((call) => call.join(" "))).toEqual([
      "booking API GET /api/hotel/health failed: TypeError",
    ]);
    log.mockRestore();
  });
});
