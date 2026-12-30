import type { GuestAccess } from "@gahyki/thehotel/http";
import { describe, expect, it } from "vitest";
import { allowsGuest } from "./guest-access";

const holdId = "0190a6f2-7c1e-7000-8000-000000000001";
const otherHold = "0190a6f2-7c1e-7000-8000-000000000002";
const bookingId = "0190a6f2-7c1e-7000-8000-0000000000b1";
const holdOf = async (id: string) => (id === bookingId ? holdId : null);
const ask = (access: GuestAccess, holdIds: string[]) => allowsGuest(access, holdIds, holdOf);

describe("guest access to holds and bookings", () => {
  it("lets in the browser whose signed cookie has the hold, for the hold and for its booking", async () => {
    for (const purpose of ["read", "release", "book"] as const) {
      expect(await ask({ kind: "hold", id: holdId, purpose }, [otherHold, holdId])).toBe(true);
      expect(await ask({ kind: "hold", id: holdId, purpose }, [otherHold])).toBe(false);
      expect(await ask({ kind: "hold", id: holdId, purpose }, [])).toBe(false);
    }
    expect(await ask({ kind: "booking", id: bookingId, purpose: "pay" }, [holdId])).toBe(true);
    expect(await ask({ kind: "booking", id: bookingId, purpose: "pay" }, [otherHold])).toBe(false);
    expect(await ask({ kind: "booking", id: otherHold, purpose: "pay" }, [otherHold])).toBe(false);
  });

  it("lets a wallet's return in from any browser, since it starts no payment", async () => {
    expect(await ask({ kind: "booking", id: bookingId, purpose: "return" }, [])).toBe(true);
  });

  it("asks for a booking's hold only when the browser holds any", async () => {
    let asked = 0;
    const counting = async (id: string) => {
      asked += 1;
      return holdOf(id);
    };
    expect(await allowsGuest({ kind: "booking", id: bookingId, purpose: "pay" }, [], counting)).toBe(false);
    expect(asked).toBe(0);
  });
});
