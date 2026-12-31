import { expect, type Locator, type Page } from "@playwright/test";

/** The narrowest phone a page must still fit (WCAG 1.4.10 reflow). */
export const NARROW_PHONE = { width: 320, height: 640 } as const;

/** `before` ends where `after` starts or earlier: none of it runs under `after`. */
export async function expectLeftOf(before: Locator, after: Locator): Promise<void> {
  const [left, right] = await Promise.all([before.boundingBox(), after.boundingBox()]);
  if (!left || !right) throw new Error("not on screen");
  expect(left.x).toBeGreaterThanOrEqual(0);
  expect(left.x + left.width).toBeLessThanOrEqual(right.x);
}

/** Where the element's text wraps: the offset of the first character of each line after the first. */
export function lineStarts(element: Locator): Promise<number[]> {
  return element.evaluate((root) => {
    const starts: number[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let offset = 0;
    let top: number | null = null;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const content = node.textContent ?? "";
      for (let index = 0; index < content.length; index++) {
        const range = document.createRange();
        range.setStart(node, index);
        range.setEnd(node, index + 1);
        const rect = range.getClientRects()[0];
        if (!rect || rect.width === 0) continue;
        if (top !== null && rect.top > top + rect.height / 2) starts.push(offset + index);
        top = rect.top;
      }
      offset += content.length;
    }
    return starts;
  });
}

/** Where each of the element's `[data-part]` starts and ends, as lineStarts counts. */
export function partRanges(element: Locator): Promise<[start: number, end: number][]> {
  return element.evaluate((root) =>
    [...root.querySelectorAll("[data-part]")].map((part) => {
      const range = document.createRange();
      range.setStart(root, 0);
      range.setEndBefore(part);
      const start = range.toString().length;
      return [start, start + (part.textContent ?? "").length] as [number, number];
    }),
  );
}

/**
 * The element wraps between its parts: where one starts, never at the dot before it (`betweenOnly` lets a line start
 * anywhere between two, as a message's own spaces and dots allow), and inside a part only when the part, on a line of
 * its own, is longer than the line, and then never between a count and its counter.
 */
export async function expectWrapsBetweenParts(element: Locator, where: string, betweenOnly = false): Promise<void> {
  const [starts, parts, shown] = await Promise.all([lineStarts(element), partRanges(element), element.textContent()]);
  expect(parts.length, where).toBeGreaterThan(0);
  const text = shown ?? "";
  const lines = [0, ...starts].map((start, index) => text.slice(start, [...starts, text.length][index]));
  const lineStart = new Set([0, ...starts]);
  const fine = (at: number) => {
    const part = parts.find(([start, end]) => start <= at && at < end);
    if (!part) return betweenOnly;
    return part[0] === at || (lineStart.has(part[0]) && !/\d/.test(text[at - 1] ?? ""));
  };
  expect(starts.every(fine), `${lines.join(" / ")} ${where}`).toBe(true);
}

/**
 * Every heading the page shows (h1, h2, and what `also` selects) is set like the others on every step: in the display
 * face (`font-display`: Cormorant on Latin pages, the language's own serif on CJK ones) at its own weight, never bold.
 */
export async function expectDisplayHeadings(page: Page, where: string, also = ""): Promise<void> {
  const { face, headings } = await page.evaluate((selector) => {
    const style = (element: Element) => {
      const { fontFamily, fontWeight } = getComputedStyle(element);
      return { family: fontFamily, weight: fontWeight };
    };
    const probe = document.createElement("span");
    probe.className = "font-display";
    document.body.append(probe);
    const display = style(probe);
    probe.remove();
    const shown = [...document.querySelectorAll(`h1, h2${selector && `, ${selector}`}`)].filter((heading) => {
      const box = heading.getBoundingClientRect();
      return box.width > 1 && box.height > 1;
    });
    return {
      face: display,
      headings: shown.map((heading) => ({ text: heading.textContent?.trim(), ...style(heading) })),
    };
  }, also);
  expect(headings.length, where).toBeGreaterThan(0);
  for (const { text, ...heading } of headings) expect(heading, `"${text}" ${where}`).toEqual(face);
}
