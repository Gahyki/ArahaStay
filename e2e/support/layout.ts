import { expect, type Locator } from "@playwright/test";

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
