import type { Page } from "@playwright/test";

/**
 * Collects CSP violations, console errors and page errors; assert the list is empty at the end of a test.
 * `allowNetworkErrors` ignores failed resources, for tests that break the network or expect an error status.
 */
export async function watchForErrors(page: Page, { allowNetworkErrors = false } = {}): Promise<string[]> {
  const errors: string[] = [];
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      console.error(`CSP violation: ${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    if (allowNetworkErrors && message.text().startsWith("Failed to load resource")) return;
    errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}
