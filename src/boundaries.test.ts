import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

type Import = { specifier: string; typeOnly: boolean };

const IMPORT =
  /\b(?:import|export)\s+(type\s+)?(?:([\w*{}\s,$]+?)\s+from\s+)?["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/g;
const TYPE_ONLY_CLAUSE = /^\{\s*(?:type\s+[\w$]+(?:\s+as\s+[\w$]+)?\s*,?\s*)+\}$/;

function importsOf(source: string): Import[] {
  return [...source.matchAll(IMPORT)].map(([, type, clause, specifier, dynamic]) => ({
    specifier: specifier ?? dynamic ?? "",
    typeOnly: Boolean(type) || TYPE_ONLY_CLAUSE.test(clause?.trim() ?? ""),
  }));
}

const files = readdirSync("src", { recursive: true, encoding: "utf8" })
  .filter((file) => /\.(ts|tsx)$/.test(file))
  .map((file) => join("src", file));
const isTest = (file: string) => /\.test\.tsx?$/.test(file);
const appFiles = files.filter((file) => !isTest(file) && !file.startsWith(join("src", "seed")));
const read = (file: string) => readFileSync(file, "utf8");
const isClient = (source: string) => /^\s*["']use client["']/.test(source);

describe("module boundaries", () => {
  it("finds the files and imports it checks", () => {
    expect(appFiles).toContain(join("src", "payments", "index.ts"));
    expect(importsOf('import { a } from "@/x";\nimport type { B } from "y";\nconst c = import("z");')).toEqual([
      { specifier: "@/x", typeOnly: false },
      { specifier: "y", typeOnly: true },
      { specifier: "z", typeOnly: false },
    ]);
    expect(importsOf('import {\n  type A,\n  type B as C,\n} from "y";')).toEqual([{ specifier: "y", typeOnly: true }]);
    expect(importsOf('import { type A, b } from "y";')).toEqual([{ specifier: "y", typeOnly: false }]);
  });

  it.each(appFiles)("%s does not import TheHotel's test helpers", (file) => {
    const testing = importsOf(read(file)).filter(({ specifier }) => specifier.startsWith("@gahyki/thehotel/testing"));
    expect(testing).toEqual([]);
  });

  it.each(files.filter((file) => file.startsWith(join("src", "payments"))))(
    "%s stays liftable: no '@/' imports and no relative imports out of src/payments",
    (file) => {
      const escaping = importsOf(read(file)).filter(({ specifier }) => {
        if (specifier.startsWith("@/")) return true;
        if (!specifier.startsWith(".")) return false;
        return !join(file, "..", specifier).startsWith(join("src", "payments"));
      });
      expect(escaping).toEqual([]);
    },
  );

  it.each(appFiles.filter((file) => isClient(read(file))))(
    "client file %s imports TheHotel at runtime only from /client and /dates, and never src/server or the own photos",
    (file) => {
      const wrong = importsOf(read(file)).filter(
        ({ specifier, typeOnly }) =>
          specifier.startsWith("@/server") ||
          // The own-photo manifest is bundled into whatever imports it; it stays on the server.
          (!typeOnly && specifier.startsWith("@/lib/site-photos")) ||
          (!typeOnly &&
            specifier.startsWith("@gahyki/thehotel") &&
            !["@gahyki/thehotel/client", "@gahyki/thehotel/dates"].includes(specifier)),
      );
      expect(wrong).toEqual([]);
    },
  );
});
