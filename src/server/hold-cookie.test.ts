import { describe, expect, it } from "vitest";
import { holdCookieOptions, readHoldIds, withHoldId } from "./hold-cookie";

const id = (n: number) => `0190a6f2-7c1e-7000-8000-${n.toString(16).padStart(12, "0")}`;

describe("hold cookie", () => {
  it("keeps the last five hold ids, newest last, without repeats", () => {
    let value: string | undefined;
    for (const n of [1, 2, 3, 4, 5, 6, 3]) value = withHoldId(value, id(n));
    expect(readHoldIds(value)).toEqual([id(2), id(4), id(5), id(6), id(3)]);
  });

  it("ignores anything that is not a hold id", () => {
    expect(readHoldIds(`${id(1)}.<script>.${id(2)}`)).toEqual([id(1), id(2)]);
    expect(readHoldIds(undefined)).toEqual([]);
    expect(() => withHoldId(undefined, "../../etc")).toThrow();
  });

  it("is HttpOnly and SameSite=Lax, and Secure on HTTPS", () => {
    expect(holdCookieOptions(new Request("http://127.0.0.1:3000/api/hotel/holds"))).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      secure: false,
      maxAge: 86400,
    });
    expect(holdCookieOptions(new Request("https://example.com/api/hotel/holds")).secure).toBe(true);
  });
});
