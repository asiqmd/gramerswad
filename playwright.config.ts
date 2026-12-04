import { defineConfig, devices } from "@playwright/test";
import { config } from "dotenv";
import { E2E } from "./tests/e2e/env";

config({ quiet: true });

/**
 * End-to-end: a production build on port 3200 against its own database (rebuilt on every run),
 * mock courier and logged SMS. Run with `pnpm test:e2e`.
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: E2E.url, trace: "retain-on-failure", locale: "bn-BD", timezoneId: "Asia/Dhaka" },
  projects: [
    { name: "desktop", grep: /@desktop/, use: { ...devices["Desktop Chrome"] } },
    { name: "phone", grep: /@phone/, use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "pnpm build && pnpm exec tsx tests/e2e/prepare.ts && pnpm exec next start -p 3200",
    url: E2E.url + "/api/health",
    timeout: 240_000,
    reuseExistingServer: false,
    env: E2E.serverEnv(),
  },
});
