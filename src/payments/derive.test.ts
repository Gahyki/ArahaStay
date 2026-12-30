import { describe, expect, it } from "vitest";
import { signingKey } from "./derive";

describe("the mock provider's signing key", () => {
  it("is the same on every instance with the site secret, and another for another secret", () => {
    const secret = "deploy-secret-0123456789abcdef0123456789";
    expect(signingKey({ HOTEL_CLIENT_KEY_SECRET: secret })).toEqual(signingKey({ HOTEL_CLIENT_KEY_SECRET: secret }));
    expect(signingKey({ HOTEL_CLIENT_KEY_SECRET: `${secret}x` })).not.toEqual(
      signingKey({ HOTEL_CLIENT_KEY_SECRET: secret }),
    );
  });

  it("without a secret is one random key that every route of this process shares", () => {
    expect(signingKey({})).toBe(signingKey({}));
    expect(signingKey({})).toHaveLength(32);
  });
});
