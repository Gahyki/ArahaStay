/** Sentences of one paragraph: Chinese and Japanese put no space between them, the other languages one. */
export function joinSentences(locale: string, ...sentences: string[]): string {
  return sentences.join(locale === "ja" || locale.startsWith("zh") ? "" : " ");
}
