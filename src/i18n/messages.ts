import type { Locale } from "./routing";

// One file per area under messages/<locale>/, so parallel sections never edit the same file.
// The browser gets only the areas its client components use, page by page (ClientMessages).
export const messageAreas = ["common", "photos", "home", "search", "stays", "booking", "admin"] as const;
export type MessageArea = (typeof messageAreas)[number];

// Read only by server code (src/email), never sent to browsers.
export const serverMessageAreas = ["email"] as const;

export async function loadMessages(locale: Locale): Promise<Record<MessageArea, Record<string, unknown>>> {
  const entries = await Promise.all(
    messageAreas.map(async (area) => {
      const file = await import(`../../messages/${locale}/${area}.json`);
      return [area, file.default as Record<string, unknown>] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<MessageArea, Record<string, unknown>>;
}
