import { describe, expect, it } from "vitest";
import { tier } from "@/components/rooms/test-data";
import { tierChoices } from "./tiers";

describe("tier choices", () => {
  it("lists the ladder top first by rank, by name in the page's language, with tier ids", () => {
    const [royal, suite, standard] = [tier("royal"), tier("suite"), tier("standard")];
    expect(tierChoices([standard, royal, suite], "ja")).toEqual([
      { id: royal.id, name: "ロイヤルファミリースイート" },
      { id: suite.id, name: "ファミリースイート" },
      { id: standard.id, name: "スタンダードツイン" },
    ]);
  });
});
