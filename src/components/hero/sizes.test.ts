import { describe, expect, it } from "vitest";
import { photos } from "@/lib/photos";
import { heroSizes } from "./sizes";

describe("heroSizes", () => {
  it("asks phones for the width the crop draws", () => {
    expect(heroSizes(photos.arahaBeach)).toBe("(max-width: 767px) 104vw, 100vw");
  });

  it("asks for at most 1.6 screens, however wide the photo", () => {
    // The owner's Araha Beach is 1660 × 700: drawn about 1.85 screens wide.
    expect(heroSizes({ width: 1660, height: 700 })).toBe("(max-width: 767px) 160vw, 100vw");
  });

  it("never asks for less than the screen's width", () => {
    expect(heroSizes({ width: 1000, height: 1500 })).toBe("(max-width: 767px) 100vw, 100vw");
  });
});
