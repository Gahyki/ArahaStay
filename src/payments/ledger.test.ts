import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { controlsEnabled, forcedDeclineCode, parseForce } from "./force";
import { fileLedger } from "./ledger";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "mock-ledger-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("the forced-outcome ledger", () => {
  it("records a key once; every other instance reads the first outcome", async () => {
    const a = fileLedger(dir);
    const b = fileLedger(dir);
    expect(await a.claim("k", "decline")).toEqual({ outcome: "decline", fresh: true });
    expect(await b.claim("k", "success")).toEqual({ outcome: "decline", fresh: false });
    expect(await b.read("k")).toBe("decline");
    expect(await b.read("other")).toBeNull();
  });

  it("writes nothing without an outcome", async () => {
    expect(await fileLedger(dir).claim("k", null)).toBeNull();
    expect(readdirSync(dir)).toEqual([]);
  });

  it("lets exactly one of many simultaneous first calls win", async () => {
    const outcomes = ["timeout", "decline", "fatal", "success", "error", "action"] as const;
    const claims = await Promise.all(outcomes.map((outcome) => fileLedger(dir).claim("same", outcome)));
    expect(claims.filter((claim) => claim?.fresh)).toHaveLength(1);
    const winner = claims.find((claim) => claim?.fresh)?.outcome;
    expect(new Set(claims.map((claim) => claim?.outcome))).toEqual(new Set([winner]));
    expect(readdirSync(dir)).toHaveLength(1);
  });

  it("keeps only the outcome: no key, guest or payment details on disk", async () => {
    await fileLedger(dir).claim("thehotel:booking-id:authorize:1", "timeout");
    const [file] = readdirSync(dir) as [string];
    expect(file).toMatch(/^[0-9a-f]{64}\.json$/);
    expect(JSON.parse(readFileSync(join(dir, file), "utf8"))).toEqual({ outcome: "timeout" });
  });
});

describe("parseForce", () => {
  it.each([
    "success",
    "decline",
    "decline:insufficient_funds",
    "decline:wallet_cancelled",
    "timeout",
    "charged_then_timeout",
    "error",
    "fatal",
    "action",
  ])("accepts %s", (value) => {
    expect(parseForce(value)).toBe(value);
  });

  it.each([null, undefined, "", "Success", "decline:", "decline:bogus", "declined", "timeout ", "1"])(
    "ignores %j",
    (value) => {
      expect(parseForce(value)).toBeNull();
    },
  );

  it("reads the decline code, or falls back to the provider's own", () => {
    expect(forcedDeclineCode("decline:expired_card", "card_declined")).toBe("expired_card");
    expect(forcedDeclineCode("decline", "card_declined")).toBe("card_declined");
  });
});

describe("controlsEnabled", () => {
  it.each([
    [{ MOCK_PAYMENT_CONTROLS: "1" }, true],
    [{ MOCK_PAYMENT_CONTROLS: "1", VERCEL: "1" }, false],
    [{ MOCK_PAYMENT_CONTROLS: "yes" }, false],
    [{ NODE_ENV: "development" }, false],
    [{}, false],
  ])("%j -> %s", (env, enabled) => {
    expect(controlsEnabled(env)).toBe(enabled);
  });
});
