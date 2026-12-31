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
