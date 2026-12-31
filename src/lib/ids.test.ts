import { describe, expect, it } from "vitest";
import { isId } from "./ids";

describe("isId", () => {
  it("accepts lower-case UUIDs only", () => {
    const id = "0190a6f2-7c1e-7000-8000-00000000000a";
    expect(isId(id)).toBe(true);
    expect(isId(id.toUpperCase())).toBe(false);
    expect(isId("return")).toBe(false);
    expect(isId(`${id}'`)).toBe(false);
    expect(isId(undefined)).toBe(false);
  });
});
