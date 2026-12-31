import { pathToFileURL } from "node:url";
import { defineConfig, devices } from "@playwright/test";
import { E2E_BASE_URL, E2E_DIST_DIR, E2E_PORT, e2eEnv } from "./e2e/env";

const GEOCODING_STUB = pathToFileURL("e2e/geocoding-stub.mjs").href;

/**
 * End-to-end tests against a production build with its own database.
 * `npm run e2e` resets the E2E database, builds into .next-e2e and starts
 * the app on port 3300 (E2E_PORT in .env), so a dev server on 3200 keeps running.
 */
export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/smtp-sink.ts",
  // One server, one database and in-memory rate limits: every project runs one
  // test at a time, except golden-pages
  workers: 8,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: E2E_BASE_URL,
    locale: "de-DE",
    timezoneId: "Europe/Berlin",
    // Without it, a missing button or link holds up the run for the 30 s of the test
    actionTimeout: 10_000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/, workers: 1 },
    // Golden masters read the untouched E2E data, so they run before the specs
    // that change it. If they fail, the other projects are skipped; run those
    // anyway with --no-deps.
    {
      // They only read, so they are the only tests that run side by side.
      // More than 8 at a time are not faster: they all wait for one server
      name: "golden-pages",
      testMatch: /(golden|widths)\.spec\.ts/,
      grepInvert: /@adds-signups/,
      dependencies: ["setup"],
      fullyParallel: true,
      workers: 8,
      snapshotPathTemplate: "{testDir}/golden/{arg}{ext}",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      // Depends on the others, so `--project=golden` runs all golden masters
      name: "golden",
      workers: 1,
      testMatch: /golden\.spec\.ts/,
      grep: /@adds-signups/,
      dependencies: ["golden-pages"],
      snapshotPathTemplate: "{testDir}/golden/{arg}{ext}",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      // One project, not one per role: projects that wait for the same one run
      // side by side, and these specs share their data and the rate limits
      name: "flows",
      workers: 1,
      testMatch: /(public|login|locale|volunteer|expert|admin)\.spec\.ts/,
      dependencies: ["golden"],
      use: { ...devices["Desktop Chrome"] },
    },
    // Changes the settings every page uses, so it runs after those
    {
      name: "settings",
      workers: 1,
      testMatch: /settings\.spec\.ts/,
      dependencies: ["flows"],
      snapshotPathTemplate: "{testDir}/golden/{arg}{ext}",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      // Several chapters next to each other. The cron jobs work through the data of all
      // specs, and the platform pages create chapters, so they run last
      name: "chapters",
      workers: 1,
      testMatch: /(chapters|platform)\.spec\.ts/,
      dependencies: ["settings"],
      snapshotPathTemplate: "{testDir}/golden/{arg}{ext}",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: process.env.E2E_SKIP_BUILD
      ? `npx tsx e2e/prepare-db.ts && npx next start -H :: -p ${E2E_PORT}`
      : `npx tsx e2e/prepare-db.ts && npx next build && npx next start -H :: -p ${E2E_PORT}`,
    // "-H ::" as in the container: there, Next.js takes this for the address of every request.
    // Not `url`: Playwright would first check that nothing answers there, and
    // under WSL (mirrored networking) a closed port hangs for ~20 s instead of
    // refusing. prepare-db.ts checks the port. Next.js prints this line once
    // it listens; requests wait until src/instrumentation.ts is done.
    wait: { stdout: /Ready in/ },
    env: {
      ...e2eEnv,
      NEXT_DIST_DIR: E2E_DIST_DIR,
      NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --import=${GEOCODING_STUB}`.trim(),
    },
    reuseExistingServer: false,
    timeout: 300_000,
    stdout: "ignore",
    stderr: "pipe",
  },
});
