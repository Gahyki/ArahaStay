import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { photos } from "@/lib/photos";
import { messageAreas, serverMessageAreas } from "./messages";
import { routing } from "./routing";

type Tree = { [key: string]: string | Tree };

function read(locale: string, area: string): Tree {
  return JSON.parse(readFileSync(`messages/${locale}/${area}.json`, "utf8"));
}

function flatten(tree: Tree, prefix = ""): Record<string, string> {
  return Object.entries(tree).reduce<Record<string, string>>((all, [key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === "string" ? Object.assign(all, { [path]: value }) : Object.assign(all, flatten(value, path));
  }, {});
}

const args = (text: string) => [...text.matchAll(/\{(\w+)/g)].map((m) => m[1]).sort();

describe.each([...messageAreas, ...serverMessageAreas])("messages/<locale>/%s.json", (area) => {
  const english = flatten(read("en", area));

  it.each(routing.locales)("%s has every English key, filled, with the same placeholders", (locale) => {
    expect(existsSync(`messages/${locale}/${area}.json`)).toBe(true);
    const messages = flatten(read(locale, area));
    expect(Object.keys(messages).sort()).toEqual(Object.keys(english).sort());
    for (const [key, text] of Object.entries(messages)) {
      expect(text.trim(), `${locale} ${area}.${key}`).not.toBe("");
      expect(args(text), `${locale} ${area}.${key}`).toEqual(args(english[key] ?? ""));
    }
  });
});

it("every photo has alt text", () => {
  expect(Object.keys(read("en", "photos")).sort()).toEqual(Object.keys(photos).sort());
});
