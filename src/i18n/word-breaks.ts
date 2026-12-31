import type { Locale } from "./routing.ts";

/**
 * The words of the building's room and tier names (src/seed/properties.ts) in the languages that write them with no
 * space between: without these a narrow phone breaks "ロイヤルファミリースイート" wherever it runs out of room,
 * even before its last character. A name made of other words keeps the browser's own breaks.
 */
export const NAME_WORDS: Partial<Record<Locale, readonly string[]>> = {
  ja: ["ロイヤル", "ラージ", "ファミリー", "スイート"],
};

/** The text in pieces a line may break between: two of the locale's words next to each other, never inside one. */
export function wordPieces(text: string, locale: string): string[] {
  const words = NAME_WORDS[locale as Locale];
  if (!words) return [text];
  const word = words.join("|");
  return text.split(new RegExp(`(?<=${word})(?=${word})`, "u"));
}
