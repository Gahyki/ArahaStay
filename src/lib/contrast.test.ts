import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/app/globals.css", "utf8");
const tokens = Object.fromEntries(
  [...css.matchAll(/--color-([a-z]+-?\d*):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]),
);

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

// WCAG AA: 4.5 for text, 3 for UI parts (borders, focus ring). Every pair the UI uses.
const pairs: [fg: string, bg: string, min: number, use: string][] = [
  ["ink-900", "sand-50", 4.5, "body text"],
  ["ink-900", "white", 4.5, "text on cards"],
  ["ink-900", "sand-100", 4.5, "text on sand bands"],
  ["ink-600", "sand-50", 4.5, "secondary text"],
  ["ink-600", "white", 4.5, "secondary text on cards"],
  ["ink-600", "sand-100", 4.5, "footer text"],
  ["white", "lagoon-700", 4.5, "primary button"],
  ["white", "lagoon-800", 4.5, "primary button, hover"],
  ["lagoon-800", "white", 4.5, "secondary button and links"],
  ["lagoon-800", "lagoon-50", 4.5, "lagoon badge, ghost hover"],
  ["lagoon-700", "sand-50", 4.5, "links on the page"],
  ["lagoon-800", "sand-50", 4.5, "ratings, room links and arrows on the page"],
  ["lagoon-800", "sand-100", 4.5, "footer links, hover"],
  ["sand-700", "sand-100", 4.5, "sand badge"],
  ["coral-700", "coral-50", 4.5, "scarcity badge"],
  ["lagoon-700", "white", 3, "secondary button border"],
  ["ink-400", "white", 3, "field and switcher borders"],
  ["ink-400", "sand-50", 3, "field borders on the page"],
  ["lagoon-900", "sand-50", 3, "focus ring"],
  ["lagoon-900", "white", 3, "focus ring on cards"],
  ["lagoon-900", "sand-100", 3, "focus ring in the footer"],
  ["lagoon-700", "sand-50", 3, "tab borders and the site's mark on the page"],
  ["ink-400", "sand-100", 3, "field borders on sand bands"],
];

describe("palette contrast", () => {
  it.each(pairs)("%s on %s ≥ %s (%s)", (fg, bg, min) => {
    expect(tokens[fg], fg).toBeDefined();
    expect(tokens[bg], bg).toBeDefined();
    expect(contrast(tokens[fg] as string, tokens[bg] as string)).toBeGreaterThanOrEqual(min);
  });
});
