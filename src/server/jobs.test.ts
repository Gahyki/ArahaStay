import { beforeEach, describe, expect, it, vi } from "vitest";

const sweepExpiredHolds = vi.hoisted(() => vi.fn());
const resolvePendingPayments = vi.hoisted(() => vi.fn());
const deliverPendingMessages = vi.hoisted(() => vi.fn());
vi.mock("@gahyki/thehotel/inventory", () => ({ sweepExpiredHolds }));
vi.mock("@gahyki/thehotel/booking", () => ({ resolvePendingPayments }));
vi.mock("@gahyki/thehotel/outbox", () => ({ deliverPendingMessages }));

const { SWEEP_BUDGET_MS, SWEEP_LIMIT, settleBooking, sweepAllExpiredHolds } = await import("./jobs");

beforeEach(() => {
  sweepExpiredHolds.mockReset();
  resolvePendingPayments.mockReset();
  deliverPendingMessages.mockReset().mockResolvedValue({ sent: 0, retried: 0, failed: 0 });
});

describe("the scheduled jobs", () => {
  it("sweep again while a call used its whole limit", async () => {
    for (const released of [SWEEP_LIMIT, SWEEP_LIMIT, 7]) sweepExpiredHolds.mockResolvedValueOnce({ released });
    expect(await sweepAllExpiredHolds()).toEqual({ released: 2 * SWEEP_LIMIT + 7 });
    expect(sweepExpiredHolds).toHaveBeenCalledTimes(3);
    expect(sweepExpiredHolds.mock.calls.every(([, options]) => options.limit === SWEEP_LIMIT)).toBe(true);
  });

  it("stop sweeping a backlog once their time is up, leaving the rest to the next run", async () => {
    let clock = 0;
    sweepExpiredHolds.mockImplementation(async () => {
      clock += SWEEP_BUDGET_MS / 2;
      return { released: sweepExpiredHolds.mock.calls.length < 5 ? SWEEP_LIMIT : 7 };
    });
    expect(await sweepAllExpiredHolds(() => clock)).toEqual({ released: 2 * SWEEP_LIMIT });
    expect(sweepExpiredHolds).toHaveBeenCalledTimes(2);
  });

  it("log a payment attempt the resolver could not settle by booking and attempt, never the error's text", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    resolvePendingPayments.mockImplementation(async (_deps, options) => {
      options.onError(new TypeError("guest Emily Carter"), { bookingId: "b-1", operation: "capture", attemptNo: 2 });
      return { settled: 0, confirmed: 0, cancelled: 0, captured: 0, refunded: 0, failed: 1 };
    });
    await settleBooking("b-1");
    expect(resolvePendingPayments.mock.calls[0]?.[1]).toMatchObject({ bookingId: "b-1" });
    expect(log.mock.calls.map((call) => call.join(" "))).toEqual([
      "payment not settled: capture #2 of booking b-1 (TypeError)",
    ]);
    expect(deliverPendingMessages.mock.calls[0]?.[1]).toEqual({ bookingId: "b-1" });
    log.mockRestore();
  });
});
