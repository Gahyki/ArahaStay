import { describe, expect, it } from "vitest";
import { building } from "@/seed/properties";
import { NAME_WORDS, wordPieces } from "./word-breaks";

describe("word pieces", () => {
  it("splits a Japanese name between its words, never inside one", () => {
    expect(wordPieces("ロイヤルファミリースイート", "ja")).toEqual(["ロイヤル", "ファミリー", "スイート"]);
    expect(wordPieces("ラージファミリースイート", "ja")).toEqual(["ラージ", "ファミリー", "スイート"]);
    // Only between two of the words: never before the mark or text that follows them.
    expect(wordPieces("ロイヤルファミリースイート・最上級", "ja")).toEqual([
      "ロイヤル",
      "ファミリー",
      "スイート・最上級",
    ]);
    expect(wordPieces("スイートルーム", "ja")).toEqual(["スイートルーム"]);
    expect(wordPieces("ジュニアスイート", "ja")).toEqual(["ジュニアスイート"]);
  });

  it("leaves languages with spaces, or that break anywhere, as they are", () => {
    expect(wordPieces("Royal Family Suite", "en")).toEqual(["Royal Family Suite"]);
    expect(wordPieces("皇家家庭套房", "zh-CN")).toEqual(["皇家家庭套房"]);
    expect(wordPieces("로열 패밀리 스위트", "ko")).toEqual(["로열 패밀리 스위트"]);
  });

  it("knows every word of the building's Japanese room and tier names", () => {
    const words = new Set(NAME_WORDS.ja);
    const named = [...building.tiers, ...building.roomTypes];
    expect(named.length).toBeGreaterThan(0);
    for (const { name } of named) {
      const ja = name.ja ?? "";
      expect(ja, name.en).not.toBe("");
      expect(
        wordPieces(ja, "ja").every((piece) => words.has(piece)),
        ja,
      ).toBe(true);
    }
  });
});
