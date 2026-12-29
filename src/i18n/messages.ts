import type { Locale } from "./routing";

// One file per area under messages/<locale>/, so parallel sections never edit the same file.
export const messageAreas = ["common", "photos", "home", "search", "booking", "admin"] as const;
export type MessageArea = (typeof messageAreas)[number];

export async function loadMessages(locale: Locale): Promise<Record<MessageArea, Record<string, unknown>>> {
  const entries = await Promise.all(
    messageAreas.map(async (area) => {
      const file = await import(`../../messages/${locale}/${area}.json`);
      return [area, file.default as Record<string, unknown>] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<MessageArea, Record<string, unknown>>;
}
