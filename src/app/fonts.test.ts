import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/app/globals.css", "utf8");

/** The --font-display-stack a `[lang="…"]` rule sets, as written. */
function displayStack(lang: string): string {
  const rule = css.match(new RegExp(`\\[lang="${lang}"\\] \\{([^}]*)\\}`))?.[1] ?? "";
  return (
    rule
      .match(/--font-display-stack:\s*([^;]*);/)?.[1]
      ?.replace(/\s+/g, " ")
      .trim() ?? ""
  );
}

// Headings and the site's numbers (docs/ui.md, Type).
describe("display type", () => {
  it.each([
    ["ja", ["Hiragino Mincho ProN", "Yu Mincho", "Noto Serif CJK JP"]],
    ["zh-CN", ["Songti SC", "Noto Serif CJK SC"]],
    ["zh-TW", ["Songti TC", "Noto Serif CJK TC"]],
    ["ko", ["AppleMyungjo", "Noto Serif CJK KR"]],
  ])(
    "%s: its own system serifs, then its own sans; no Latin display face, no SimSun, PMingLiU or Batang",
    (lang, serifs) => {
      const stack = displayStack(lang);
      for (const serif of serifs) expect(stack).toContain(serif);
      expect(stack.startsWith(serifs[0] === "AppleMyungjo" ? "AppleMyungjo" : `"${serifs[0]}"`)).toBe(true);
      expect(stack.endsWith("var(--font-text)")).toBe(true);
      expect(stack).not.toMatch(
        /font-display-face|Cormorant|SimSun|NSimSun|PMingLiU|MingLiU|Batang|Gungsuh|\bserif\b(?!-)/,
      );
    },
  );

  it("is the Latin display face on every other page, then the page language's text face", () => {
    expect(css).toMatch(
      /html,\s*\[lang="en"\] \{\s*--font-display-stack: var\(--font-display-face\), var\(--font-text\);/,
    );
  });
});
