import { readFileSync } from "node:fs";
import type { Stay } from "@gahyki/thehotel";
import { type Page, test } from "@playwright/test";
import { seedPlan, seedToday } from "../../src/seed/plan.ts";

// Helpers for the property page specs. The seed plan gives every date the seed books, from the same today as `npm run seed`.

export const locales = ["en", "zh-CN", "zh-TW", "ja", "ko"] as const;
export type Locale = (typeof locales)[number];

export const plan = seedPlan(seedToday());

export function stayUrl(locale: Locale, slug: string, stay: Stay | null): string {
  return `/${locale}/stays/${slug}${stay ? `?checkIn=${stay.checkIn}&checkOut=${stay.checkOut}` : ""}`;
}

type Tree = { [key: string]: string | Tree };

/** A message of messages/<locale>/stays.json by dotted key, with {placeholders} filled in. */
export function message(locale: Locale, key: string, values: Record<string, string | number> = {}): string {
  const tree = JSON.parse(readFileSync(`messages/${locale}/stays.json`, "utf8")) as Tree;
  const found = key
    .split(".")
    .reduce<string | Tree | undefined>((node, part) => (typeof node === "object" ? node[part] : undefined), tree);
  if (typeof found !== "string") throw new Error(`no message stays.${key}`);
  return found.replace(/\{(\w+)\}/g, (all, name: string) => String(values[name] ?? all));
}

/** Every console error, page error and CSP violation on the page. */
export function watchForErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

export function reportCspViolations() {
  test.beforeEach(async ({ context }) => {
    await context.addInitScript(() => {
      document.addEventListener("securitypolicyviolation", (e) => {
        console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI}`);
      });
    });
  });
}

export const HOLD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
