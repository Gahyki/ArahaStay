import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import type { ReactNode } from "react";
import type { MessageArea } from "./messages";

/**
 * Sends the browser only the message areas the client components below use, and `common` (the language switcher
 * is on every page). A nested provider replaces its parent's messages; it does not add to them.
 */
export async function ClientMessages({ areas = [], children }: { areas?: MessageArea[]; children: ReactNode }) {
  const messages = await getMessages();
  const picked = Object.fromEntries(["common", ...areas].map((area) => [area, messages[area as MessageArea]]));
  return <NextIntlClientProvider messages={picked}>{children}</NextIntlClientProvider>;
}
