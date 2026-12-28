import { randomBytes } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";

// Fresh random passwords for the throwaway E2E staff. They are never printed or saved.
// Set once in the runner; workers and web servers inherit them.
process.env.E2E_OWNER_PASSWORD ||= randomBytes(18).toString("base64url");
process.env.E2E_STAFF_PASSWORD ||= randomBytes(18).toString("base64url");
process.env.E2E_DEMO_PASSWORD ||= randomBytes(18).toString("base64url");
// Screenshots start from the plain demo data, without the rows the tests need
if (process.argv.some((a) => a.includes("screenshots"))) process.env.E2E_SHOTS = "1";

// E2E_SLOT=1: its own ports, database and build, so two runs can go side by side
const SLOT = Number(process.env.E2E_SLOT || 0);
const PORT = 3461 + SLOT;
const ADMIN = `http://localhost:${PORT}`;
const API = (process.env.E2E_API = `http://localhost:${4401 + SLOT}`);
const chrome = devices["Desktop Chrome"];

export default defineConfig({
  testDir: "./e2e",
  outputDir: `test-results/${SLOT}`,
  // One shared database: run tests one at a time
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    baseURL: ADMIN,
    locale: "mn-MN",
    // Not Ulaanbaatar on purpose: calendar dates must not shift
    timezoneId: "America/New_York",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", testMatch: /.*\.spec\.ts/, use: { ...chrome, viewport: { width: 1280, height: 800 } } },
    { name: "tablet", testMatch: /.*\.spec\.ts/, use: { ...chrome, viewport: { width: 1024, height: 768 } } },
    { name: "screenshots", testMatch: /screenshots\.shot\.ts/, use: { ...chrome } },
  ],
  webServer: [
    {
      command: "node e2e/start-backend.cjs",
      url: `${API}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      stdout: "pipe",
    },
    {
      // Production build in its own folder, pointed at the E2E backend
      command: `npx next build && npx next start -p ${PORT}`,
      url: `${ADMIN}/login`,
      reuseExistingServer: false,
      timeout: 300_000,
      env: { NEXT_DIST_DIR: SLOT ? `.next-e2e-${SLOT}` : ".next-e2e", NEXT_PUBLIC_API_URL: API, NEXT_PUBLIC_DEMO: "true" },
    },
  ],
});
