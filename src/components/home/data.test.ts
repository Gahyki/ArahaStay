import { afterEach, describe, expect, it, vi } from "vitest";
import { homeProperties, propertyDetails, topReviews } from "./data";

const thehotel = vi.hoisted(() => ({ listProperties: vi.fn(), listReviews: vi.fn(), getPropertyDetail: vi.fn() }));
vi.mock("@gahyki/thehotel/search", () => thehotel);
vi.mock("@/server/hotel", () => ({ hotel: {} }));

const refused = () => Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:5432"), { code: "ECONNREFUSED" });
const listing = { properties: [{ id: "p1", slug: "araha-beach", name: { en: "Beachside" } }], rating: null };

afterEach(() => {
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

describe("home data", () => {
  it("answers null for every section when the database is down, logging only the error name", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    thehotel.listProperties.mockRejectedValue(refused());
    await expect(homeProperties()).resolves.toBeNull();
    await expect(topReviews()).resolves.toBeNull();
    await expect(propertyDetails()).resolves.toBeNull();
    expect(log).toHaveBeenCalledWith("home listProperties failed: Error");
    expect(log.mock.calls.flat().join(" ")).not.toContain("127.0.0.1");
  });

  it("keeps the listing when only the reviews fail", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    thehotel.listProperties.mockResolvedValue(listing);
    thehotel.listReviews.mockRejectedValue(refused());
    thehotel.getPropertyDetail.mockResolvedValue({ slug: "araha-beach", nearby: [] });
    await expect(homeProperties()).resolves.toBe(listing);
    await expect(topReviews()).resolves.toBeNull();
    await expect(propertyDetails()).resolves.toEqual([{ slug: "araha-beach", nearby: [] }]);
  });

  it("names each review's property", async () => {
    thehotel.listProperties.mockResolvedValue(listing);
    thehotel.listReviews.mockResolvedValue([{ id: "r1" }]);
    await expect(topReviews()).resolves.toEqual([{ id: "r1", propertyName: { en: "Beachside" } }]);
    expect(thehotel.listReviews).toHaveBeenCalledWith({}, "p1", { order: "top", limit: 6 });
  });
});
