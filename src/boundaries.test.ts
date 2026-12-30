import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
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
const isServerActions = (source: string) => /^\s*["']use server["']/.test(source);

/** The file under src an `@/` or relative import names; null for packages and non-code files. */
function resolveLocal(from: string, specifier: string): string | null {
  const base = specifier.startsWith("@/")
    ? join("src", specifier.slice(2))
    : specifier.startsWith(".")
      ? join(dirname(from), specifier)
      : null;
  if (base === null) return null;
  const candidates = [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")];
  return candidates.find((candidate) => files.includes(candidate)) ?? null;
}

/**
 * Every file under src that a client file brings into the browser's bundle: its runtime imports, followed through
 * the files they import at runtime. A "use server" file reaches the browser only as references to its actions.
 */
function clientGraph(entry: string): string[] {
  const graph = [entry];
  for (const file of graph) {
    for (const { specifier, typeOnly } of importsOf(read(file))) {
      const target = typeOnly ? null : resolveLocal(file, specifier);
      if (target && !graph.includes(target) && !isServerActions(read(target))) graph.push(target);
    }
  }
  return graph;
}

/** A runtime import that must stay out of the browser: server code, the own-photo manifest, server TheHotel entries. */
function serverOnly(from: string, specifier: string): boolean {
  const target = resolveLocal(from, specifier) ?? "";
  return (
    target.startsWith(join("src", "server")) ||
    target.startsWith(join("src", "lib", "site-photos")) ||
    specifier === "site-photos-manifest" ||
    (specifier.startsWith("@gahyki/thehotel") &&
      !["@gahyki/thehotel/client", "@gahyki/thehotel/dates"].includes(specifier))
  );
}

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
    expect(resolveLocal(join("src", "components", "property", "Gallery.tsx"), "./photo")).toBe(
      join("src", "components", "property", "photo.ts"),
    );
    expect(resolveLocal(join("src", "app", "x.ts"), "@/lib/site-photos")).toBe(
      join("src", "lib", "site-photos", "index.ts"),
    );
    // room-view imports photo, which imports the own photos.
    expect(clientGraph(join("src", "components", "rooms", "room-view.ts"))).toContain(
      join("src", "lib", "site-photos", "index.ts"),
    );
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

  // The manifest and server code are bundled into whatever imports them, also through a file without "use client".
  it.each(appFiles.filter((file) => isClient(read(file))))(
    "client file %s brings no server code or own-photo manifest into the browser through its imports",
    (file) => {
      const wrong = clientGraph(file).flatMap((module) =>
        importsOf(read(module))
          .filter(({ specifier, typeOnly }) => !typeOnly && serverOnly(module, specifier))
          .map(({ specifier }) => `${module} imports ${specifier}`),
      );
      expect(wrong).toEqual([]);
    },
  );
});
