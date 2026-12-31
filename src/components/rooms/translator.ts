import type { useTranslations } from "next-intl";

/** The translator for messages/<locale>/stays.json, from getTranslations("stays") or createTranslator. */
export type StaysTranslator = ReturnType<typeof useTranslations<"stays">>;
