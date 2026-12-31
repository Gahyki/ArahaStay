import type { BookingApiOptions } from "@gahyki/thehotel/http";
import { describe, expect, it, vi } from "vitest";
import { logApiError } from "@/server/error-log";

const created = vi.hoisted(() => ({ options: null as BookingApiOptions | null }));
vi.mock("@gahyki/thehotel/http", async (original) => ({
  ...(await original<typeof import("@gahyki/thehotel/http")>()),
  createBookingApi: (options: BookingApiOptions) => {
    created.options = options;
    return { handle: async () => Response.json({ data: [] }) };
  },
}));
vi.mock("@/server/hotel", () => ({ hotel: { settings: {}, clock: { now: () => new Date() } } }));

const { GET } = await import("./route");

describe("the booking API route", () => {
  it("has TheHotel tell it every error it answers 500 for, so the log says which", async () => {
    expect((await GET(new Request("http://127.0.0.1/api/hotel/regions"))).status).toBe(200);
    expect(created.options?.onError).toBe(logApiError);
    expect(created.options?.basePath).toBe("/api/hotel");
  });
});
