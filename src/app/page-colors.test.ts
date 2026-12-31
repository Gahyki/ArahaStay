import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PAGE_COLORS } from "./page-colors";

const css = readFileSync("src/app/globals.css", "utf8");
const token = (name: string) => css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6});`))?.[1];

describe("the page's colors", () => {
  it("is the owner's warm white, a little whiter than the concept's tan", () => {
    expect(token("sand-50")).toBe("#fbf9f5");
  });

  it("are the tokens of globals.css wherever the page sets them by hand", () => {
    expect(PAGE_COLORS).toEqual({ background: token("sand-50"), text: token("ink-900"), link: token("lagoon-700") });
  });
});
