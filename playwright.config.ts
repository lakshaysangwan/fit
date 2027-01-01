import { defineConfig, devices } from "@playwright/test";
import { E2E_ORIGIN } from "./e2e/env.ts";

const OFFLINE_SPEC = /offline\.spec\.ts/;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 4,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: [["list"]],
  use: { baseURL: E2E_ORIGIN, locale: "en-IN", timezoneId: "Asia/Kolkata", trace: "retain-on-failure" },
  projects: [
    { name: "android", use: { ...devices["Pixel 7"] } },
    // Safari's engine at iPhone size. Playwright cannot run its service worker offline, so that spec stays on Chromium.
    { name: "iphone", use: { ...devices["iPhone 14"] }, testIgnore: OFFLINE_SPEC },
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } }, testIgnore: OFFLINE_SPEC },
  ],
  webServer: { command: "node scripts/e2e-server.ts", url: `${E2E_ORIGIN}/api/config`, timeout: 90_000, reuseExistingServer: !!process.env.E2E_REUSE, stdout: "ignore", stderr: "pipe" },
});
