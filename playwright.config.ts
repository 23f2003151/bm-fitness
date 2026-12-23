import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests",
  testMatch: /.*\.spec\.ts/,
  timeout: 60_000,
  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:3000",
    // PW_CHANNEL=chrome runs the tests in an installed Chrome instead of Playwright's own build
    ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
  },
  webServer: process.env.BASE_URL ? undefined : { command: "npm run build && npm run start", url: "http://localhost:3000", timeout: 240_000, reuseExistingServer: true },
  projects: [
    { name: "desktop", testIgnore: /api\//, use: { ...devices["Desktop Chrome"], ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}), viewport: { width: 1440, height: 900 } } },
    { name: "mobile", testIgnore: /api\//, use: { ...devices["Pixel 7"], ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}) } },
    // backend tests: validation, the workflow against a real PostgreSQL (TEST_DATABASE_URL) and the HTTP contract
    { name: "api", testMatch: /api\/.*\.spec\.ts/ },
  ],
});
