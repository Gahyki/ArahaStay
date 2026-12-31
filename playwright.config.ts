import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";
import {
  adminPort,
  multiBaseURL,
  multiDatabaseURL,
  multiPort,
  noDbBaseURL,
  noDbPort,
  unreachableDatabaseURL,
  vercelPort,
} from "./e2e/support/servers";

// Runs against a production server: `npm run build` first. E2E_BASE_URL points at a server you started yourself.
const port = process.env.E2E_PORT ?? "3100";
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${port}`;
// A second server has the local admin opt-in, for e2e/admin; a third runs as on Vercel (VERCEL=1) with every
// local opt-in set, to show they do nothing on a deployment; another has no database, for the site's error page.

// The server gets DATABASE_URL from the environment: a migrated and seeded database (`npm run seed`).
// It runs with the mock payment force switch, one-minute holds and emails written to E2E_MAIL_DIR.
export const e2eMailDir = process.env.E2E_MAIL_DIR ?? join(tmpdir(), "arahastay-e2e-mail");
const serverEnv = { MOCK_PAYMENT_CONTROLS: "1", HOTEL_HOLD_MINUTES: "1", MAIL_TRANSPORT: "file", MAIL_DIR: e2eMailDir };
const optIns = { MOCK_PAYMENT_CONTROLS: "1", HOTEL_HOLD_MINUTES: "1", ADMIN_LOCAL_ACCESS: "1", HOST: "127.0.0.1" };
// Test-only value: VERCEL turns the per-client hold cap on, which needs a key of 32 or more characters. MAIL_DIR
// is the mailbox e2e/admin/vercel.spec.ts reads, so a server that wrongly wrote emails there would fail it.
const vercelEnv = {
  ...optIns,
  VERCEL: "1",
  HOTEL_CLIENT_KEY_SECRET: "e2e-only-hold-cap-key-for-the-vercel-check",
  MAIL_DIR: e2eMailDir,
};

// The multi-building project (e2e/multi) has a database of its own with a second building. CI must run it; locally it
// is left out, with a note, when E2E_MULTI_DATABASE_URL is unset.
if (!multiDatabaseURL) {
  if (process.env.CI)
    throw new Error("Set E2E_MULTI_DATABASE_URL: CI runs the multi-building project (README, Checks)");
  console.warn("E2E_MULTI_DATABASE_URL is unset: the multi-building project (e2e/multi) is left out (README, Checks)");
}
const multi = multiDatabaseURL
  ? [
      {
        name: "multi",
        testMatch: "multi/**/*.spec.ts",
        use: { ...devices["Desktop Chrome"], baseURL: multiBaseURL },
        metadata: { databaseURL: multiDatabaseURL },
      },
    ]
  : [];
const multiServer =
  multiDatabaseURL && !process.env.E2E_MULTI_BASE_URL
    ? [
        {
          command: "npm run start",
          env: { ...serverEnv, PORT: multiPort, DATABASE_URL: multiDatabaseURL },
          url: `${multiBaseURL}/en`,
          reuseExistingServer: !process.env.CI,
        },
      ]
    : [];

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", testIgnore: "multi/**", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", testIgnore: "multi/**", use: { ...devices["Pixel 7"] } },
    ...multi,
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : [
        {
          command: "npm run start",
          env: { ...serverEnv, PORT: port },
          url: `${baseURL}/en`,
          reuseExistingServer: !process.env.CI,
        },
        {
          command: "npm run start",
          env: { ...serverEnv, PORT: adminPort, HOST: "127.0.0.1", ADMIN_LOCAL_ACCESS: "1" },
          url: `http://127.0.0.1:${adminPort}/en/admin`,
          reuseExistingServer: !process.env.CI,
        },
        {
          command: "npm run start",
          env: { ...vercelEnv, PORT: vercelPort },
          url: `http://127.0.0.1:${vercelPort}/en`,
          reuseExistingServer: !process.env.CI,
        },
        {
          command: "npm run start",
          env: { ...serverEnv, PORT: noDbPort, DATABASE_URL: unreachableDatabaseURL },
          // A page that reads no database: every other one shows the error page here.
          url: `${noDbBaseURL}/en/credits`,
          reuseExistingServer: !process.env.CI,
        },
        ...multiServer,
      ],
});
