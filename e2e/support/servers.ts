// The admin pages need a server with ADMIN_LOCAL_ACCESS=1 on a loopback HOST, next to the main E2E server
// (playwright.config.ts). E2E_ADMIN_BASE_URL points at one you started yourself.
export const adminPort = process.env.E2E_ADMIN_PORT ?? "3101";
export const adminBaseURL = process.env.E2E_ADMIN_BASE_URL ?? `http://127.0.0.1:${adminPort}`;
