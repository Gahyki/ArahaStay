import { existsSync, readFileSync } from "node:fs";
import { type MessageFormatElement, parse, TYPE } from "@formatjs/icu-messageformat-parser";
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

/** The arguments and rich-text tags a message uses, as next-intl's ICU parser reads it (it throws on bad syntax). */
function slots(text: string): { args: string[]; tags: string[] } {
  const args = new Set<string>();
  const tags = new Set<string>();
  const walk = (elements: MessageFormatElement[]) => {
    for (const element of elements) {
      if (element.type === TYPE.literal || element.type === TYPE.pound) continue;
      if (element.type === TYPE.tag) {
        // <w> only keeps a phrase on one line; any language may use it where its line breaks need it.
        if (element.value !== "w") tags.add(element.value);
        walk(element.children);
        continue;
      }
      args.add(element.value);
      if (element.type === TYPE.plural || element.type === TYPE.select) {
        for (const option of Object.values(element.options)) walk(option.value);
      }
    }
  };
  walk(parse(text));
  return { args: [...args].sort(), tags: [...tags].sort() };
}

describe.each([...messageAreas, ...serverMessageAreas])("messages/<locale>/%s.json", (area) => {
  const english = flatten(read("en", area));

  it.each(routing.locales)(
    "%s has every English key, filled, valid ICU, with the same arguments and tags",
    (locale) => {
      expect(existsSync(`messages/${locale}/${area}.json`)).toBe(true);
      const messages = flatten(read(locale, area));
      expect(Object.keys(messages).sort()).toEqual(Object.keys(english).sort());
      for (const [key, text] of Object.entries(messages)) {
        const where = `${locale} ${area}.${key}`;
        expect(text.trim(), where).not.toBe("");
        expect(() => slots(text), where).not.toThrow();
        expect(slots(text), where).toEqual(slots(english[key] ?? ""));
      }
    },
  );
});

it("every photo has alt text", () => {
  expect(Object.keys(read("en", "photos")).sort()).toEqual(Object.keys(photos).sort());
});

it("names buildings, not apartments, where each card or tab is a building (two or more buildings)", () => {
  const home = flatten(read("en", "home"));
  for (const key of ["stays.title", "stays.intro", "location.tabsLabel", "socialProof.across"]) {
    expect(home[key], key).toMatch(/building/);
  }
});
