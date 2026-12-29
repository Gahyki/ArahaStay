import { describe, expect, it } from "vitest";
import { isScheduledRequest } from "./cron-auth";

const secret = "a-random-secret-of-32-characters";

describe("isScheduledRequest", () => {
  it("accepts the bearer token Vercel sends", () => {
    expect(isScheduledRequest(`Bearer ${secret}`, secret)).toBe(true);
  });

  it.each([
    [null, secret],
    ["", secret],
    [secret, secret],
    [`Bearer ${secret}x`, secret],
    [`bearer ${secret}`, secret],
    ["Bearer ", ""],
    ["Bearer undefined", undefined],
    ["Bearer short", "short"],
  ])("refuses %j when the secret is %j", (authorization, configured) => {
    expect(isScheduledRequest(authorization, configured)).toBe(false);
  });
});
