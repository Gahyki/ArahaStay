// The extra servers next to the main E2E server (playwright.config.ts starts them); *_BASE_URL points at one you
// started yourself. Admin pages need ADMIN_LOCAL_ACCESS=1 on a loopback HOST.
export const adminPort = process.env.E2E_ADMIN_PORT ?? "3101";
export const adminBaseURL = process.env.E2E_ADMIN_BASE_URL ?? `http://127.0.0.1:${adminPort}`;
// Runs as on Vercel (VERCEL=1), with the local opt-ins set.
export const vercelPort = process.env.E2E_VERCEL_PORT ?? "3102";
export const vercelBaseURL = process.env.E2E_VERCEL_BASE_URL ?? `http://127.0.0.1:${vercelPort}`;
// On E2E_MULTI_DATABASE_URL: the demo seed and a made-up second building (e2e/multi/seed.ts), for e2e/multi.
export const multiPort = process.env.E2E_MULTI_PORT ?? "3103";
export const multiBaseURL = process.env.E2E_MULTI_BASE_URL ?? `http://127.0.0.1:${multiPort}`;
export const multiDatabaseURL = process.env.E2E_MULTI_DATABASE_URL || null;
// Its database out of reach (nothing listens on port 1), for the site's error page.
export const noDbPort = process.env.E2E_NO_DB_PORT ?? "3104";
export const noDbBaseURL = process.env.E2E_NO_DB_BASE_URL ?? `http://127.0.0.1:${noDbPort}`;
export const unreachableDatabaseURL = "postgres://arahastay@127.0.0.1:1/arahastay";
