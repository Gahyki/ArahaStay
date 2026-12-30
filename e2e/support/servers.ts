// The extra servers next to the main E2E server (playwright.config.ts starts them); *_BASE_URL points at one you
// started yourself. Admin pages need ADMIN_LOCAL_ACCESS=1 on a loopback HOST.
export const adminPort = process.env.E2E_ADMIN_PORT ?? "3101";
export const adminBaseURL = process.env.E2E_ADMIN_BASE_URL ?? `http://127.0.0.1:${adminPort}`;
// Runs as on Vercel (VERCEL=1), with the local opt-ins set.
export const vercelPort = process.env.E2E_VERCEL_PORT ?? "3102";
export const vercelBaseURL = process.env.E2E_VERCEL_BASE_URL ?? `http://127.0.0.1:${vercelPort}`;
