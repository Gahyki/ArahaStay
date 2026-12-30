import { describe, expect, it } from "vitest";
import { clockOffset, formatRemaining, offsetFor, remainingMs } from "./countdown";

const serverNow = Date.parse("2028-02-27T06:00:00.000Z");
const expiresAt = serverNow + 15 * 60_000;

describe("hold countdown", () => {
  it.each([
    ["on time", 0],
    ["3 hours fast", 3 * 3_600_000],
    ["a day slow", -86_400_000],
    ["in another time zone's wrong setting", 9 * 3_600_000 + 1234],
  ])("follows the server's clock when the device clock is %s", (_name, skew) => {
    const deviceAtLoad = serverNow + skew;
    const offset = clockOffset(serverNow, deviceAtLoad);
    expect(remainingMs(expiresAt, deviceAtLoad, offset)).toBe(15 * 60_000);
    expect(remainingMs(expiresAt, deviceAtLoad + 61_000, offset)).toBe(15 * 60_000 - 61_000);
    expect(formatRemaining(remainingMs(expiresAt, deviceAtLoad + 61_000, offset))).toBe("13:59");
    expect(remainingMs(expiresAt, deviceAtLoad + 15 * 60_000, offset)).toBe(0);
    expect(remainingMs(expiresAt, deviceAtLoad + 20 * 60_000, offset)).toBe(0);
  });

  it("keeps the first offset of a rendered page when Back shows it again", () => {
    const seen = new Map<number, number>();
    const deviceAtLoad = serverNow + 5_000;
    expect(offsetFor(serverNow, deviceAtLoad, seen)).toBe(-5_000);
    // Five minutes elsewhere, then Back: the same server time comes again, and five minutes are gone from the hold.
    const offset = offsetFor(serverNow, deviceAtLoad + 5 * 60_000, seen);
    expect(offset).toBe(-5_000);
    expect(remainingMs(expiresAt, deviceAtLoad + 5 * 60_000, offset)).toBe(10 * 60_000);
    expect(offsetFor(serverNow + 60_000, deviceAtLoad + 6 * 60_000, seen)).toBe(-5 * 60_000 - 5_000);
  });

  it("formats minutes and seconds, rounding seconds up so 0:00 only shows at the end", () => {
    expect(formatRemaining(15 * 60_000)).toBe("15:00");
    expect(formatRemaining(59_001)).toBe("1:00");
    expect(formatRemaining(1)).toBe("0:01");
    expect(formatRemaining(0)).toBe("0:00");
    expect(formatRemaining(-5)).toBe("0:00");
    expect(formatRemaining(3_725_000)).toBe("1:02:05");
  });
});
