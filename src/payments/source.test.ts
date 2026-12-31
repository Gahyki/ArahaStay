import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ADAPTERS = {
  "card.ts": "Stripe",
  "alipay.ts": "Alipay",
  "wechat-pay.ts": "WeChat Pay",
  "kakao-pay.ts": "Kakao Pay",
} as const;
const OPERATIONS = ["authorize", "capture", "cancelAuthorization", "refund", "retrieve"] as const;

/** Each port method's body, from its `async name(` line to the next method or the end of the object. */
function methodBodies(source: string): Map<string, string> {
  const starts = [...source.matchAll(/^ {2}async (\w+)\(/gm)].map((match) => ({
    name: match[1] ?? "",
    at: match.index,
  }));
  return new Map(starts.map(({ name, at }, i) => [name, source.slice(at, starts[i + 1]?.at ?? source.length)]));
}

describe("every place a real provider would be called says so", () => {
  it("finds the adapters and every port method in each", () => {
    expect(
      readdirSync("src/payments/adapters")
        .filter((file) => file !== "wallet.ts")
        .sort(),
    ).toEqual(Object.keys(ADAPTERS).sort());
    expect([...methodBodies("x = {\n  async authorize(a) {}\n  async refund(b) {}\n};").keys()]).toEqual([
      "authorize",
      "refund",
    ]);
  });

  it.each(Object.entries(ADAPTERS))("%s has a TODO naming %s in each of its five methods", (file, provider) => {
    const bodies = methodBodies(readFileSync(join("src/payments/adapters", file), "utf8"));
    expect([...bodies.keys()].sort()).toEqual([...OPERATIONS].sort());
    for (const [name, body] of bodies) {
      expect(body, `${file} ${name}`).toContain(`// TODO: integrate real ${provider} call`);
    }
  });

  it("the email transport marks where a real email provider goes", () => {
    expect(readFileSync("src/email/transport.ts", "utf8")).toContain("// TODO: integrate real email provider");
  });
});

describe("src/payments stays liftable", () => {
  const files = readdirSync("src/payments", { recursive: true, encoding: "utf8" }).filter((file) =>
    /\.tsx?$/.test(file),
  );

  it.each(files)("%s imports nothing through '@/'", (file) => {
    const source = readFileSync(join("src/payments", file), "utf8");
    const specifiers = [...source.matchAll(/(?:from\s+|import\s*\(\s*)["']([^"']+)["']/g)].map((match) => match[1]);
    expect(specifiers.filter((specifier) => specifier?.startsWith("@/"))).toEqual([]);
    if (/\.test\.tsx?$/.test(file)) return;
    const outside = specifiers.filter(
      (specifier) =>
        specifier &&
        !specifier.startsWith(".") &&
        !specifier.startsWith("node:") &&
        !["@gahyki/thehotel/payments", "react"].includes(specifier),
    );
    expect(outside, "only @gahyki/thehotel/payments, React and Node built-ins").toEqual([]);
  });
});
