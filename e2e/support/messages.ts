import { readFileSync } from "node:fs";
import { createTranslator, type MessageKeys, type Messages, type NestedKeyOf } from "next-intl";
import type { Locale } from "./plan";

// The site's messages, formatted by next-intl as the pages do.

type Area = keyof Messages;

export function messages<A extends Area>(locale: Locale, area: A): Messages[A] {
  return JSON.parse(readFileSync(`messages/${locale}/${area}.json`, "utf8"));
}

/** A message by its path in the area, e.g. text("ja", "booking", "confirmation.title"); throws when it is missing. */
export function text<A extends Area>(
  locale: Locale,
  area: A,
  path: MessageKeys<Messages[A], NestedKeyOf<Messages[A]>>,
  values: Record<string, string | number> = {},
): string {
  const t = createTranslator({
    locale,
    messages: { [area]: messages(locale, area) } as Pick<Messages, A>,
    timeZone: "Asia/Tokyo",
    onError: (error) => {
      throw error;
    },
  });
  return (t as unknown as (key: string, values: Record<string, string | number>) => string)(`${area}.${path}`, values);
}
