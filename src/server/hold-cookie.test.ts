import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { holdCookieKey, holdCookieOptions, readHoldIds, withHoldId } from "./hold-cookie";

const id = (n: number) => `0190a6f2-7c1e-7000-8000-${n.toString(16).padStart(12, "0")}`;
const key = holdCookieKey({ HOTEL_CLIENT_KEY_SECRET: "unit-test-hold-cookie-secret-0000000000" });
const otherKey = holdCookieKey({ HOTEL_CLIENT_KEY_SECRET: "another-secret-for-the-hold-cookie-00000" });

describe("hold cookie", () => {
  it("keeps the last five hold ids, newest last, without repeats", () => {
    let value: string | undefined;
    for (const n of [1, 2, 3, 4, 5, 6, 3]) value = withHoldId(value, id(n), key);
    expect(readHoldIds(value, key)).toEqual([id(2), id(4), id(5), id(6), id(3)]);
  });

  it("reads only ids this server signed: a browser cannot add a hold it only knows the id of", () => {
    const signed = withHoldId(undefined, id(1), key);
    expect(readHoldIds(signed, key)).toEqual([id(1)]);
    expect(readHoldIds(id(1), key)).toEqual([]);
    expect(readHoldIds(`${id(1)}~`, key)).toEqual([]);
    expect(readHoldIds(signed, otherKey)).toEqual([]);
    // The tag is over the id: another id's tag, a cut tag or an extra part does not do.
    const [, tag] = signed.split("~");
    expect(readHoldIds(`${id(2)}~${tag}`, key)).toEqual([]);
    expect(readHoldIds(`${id(1)}~${tag?.slice(0, -1)}`, key)).toEqual([]);
    expect(readHoldIds(`${signed}~${tag}`, key)).toEqual([]);
    // Nor does a plain hash of the id.
    expect(readHoldIds(`${id(1)}~${createHash("sha256").update(id(1)).digest("base64url")}`, key)).toEqual([]);
    // A forged entry is dropped; the signed ones next to it stay, and the next write leaves it out.
    const mixed = `${id(3)}.${signed}`;
    expect(readHoldIds(mixed, key)).toEqual([id(1)]);
    expect(readHoldIds(withHoldId(mixed, id(4), key), key)).toEqual([id(1), id(4)]);
  });

  it("ignores anything that is not a hold id", () => {
    const signed = withHoldId(withHoldId(undefined, id(1), key), id(2), key);
    const [first, second] = signed.split(".");
    expect(readHoldIds(`${first}.<script>.${second}`, key)).toEqual([id(1), id(2)]);
    expect(readHoldIds(undefined, key)).toEqual([]);
    expect(() => withHoldId(undefined, "../../etc", key)).toThrow();
  });

  it("is keyed by HOTEL_CLIENT_KEY_SECRET, else by one random key per server process", () => {
    const again = holdCookieKey({ HOTEL_CLIENT_KEY_SECRET: "unit-test-hold-cookie-secret-0000000000" });
    expect(again.equals(key)).toBe(true);
    expect(key.equals(otherKey)).toBe(false);
    // Not the secret itself: a key of its own, derived from it.
    expect(key.equals(Buffer.from("unit-test-hold-cookie-secret-0000000000"))).toBe(false);
    const local = holdCookieKey({});
    expect(local).toHaveLength(32);
    expect(holdCookieKey({ HOTEL_CLIENT_KEY_SECRET: "" }).equals(local)).toBe(true);
    expect(local.equals(key)).toBe(false);
    expect(readHoldIds(withHoldId(undefined, id(1)), holdCookieKey())).toEqual([id(1)]);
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
