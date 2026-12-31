import type { Page } from "@playwright/test";
import { expect } from "./test";

// Shared by e2e/home and e2e/multi: the home page's order in either mode.
export const HOME_ORDER = ["hero-title", "stays-title", "reviews-title", "location-title"];

/** Waits for every section, then answers the home page's sections by heading id, in page order and top to bottom. */
export async function homeSections(page: Page): Promise<string[]> {
  for (const id of HOME_ORDER) await expect(page.locator(`main section[aria-labelledby='${id}']`)).toHaveCount(1);
  const sections = await page
    .locator("main section[aria-labelledby]")
    .evaluateAll((all) =>
      all
        .filter((section) => !section.parentElement?.closest("section"))
        .map((section) => ({ id: section.getAttribute("aria-labelledby"), top: section.getBoundingClientRect().top })),
    );
  const tops = sections.map((section) => section.top);
  expect(tops).toEqual([...tops].sort((a, b) => a - b));
  return sections.map((section) => section.id ?? "");
}
