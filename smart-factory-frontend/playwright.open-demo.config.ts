import { defineConfig, devices } from "@playwright/test";

// The open demo needs no server data, so the web files are served without an API.
// The hosted first page appears only on a host other than the local one.
export default defineConfig({
  testDir: "e2e",
  testMatch: "open-demo.spec.ts",
  outputDir: "test-results/open-demo",
  workers: 1,
  retries: 0,
  timeout: 90000,
  expect: { timeout: 20000 },
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    viewport: { width: 1360, height: 820 },
    baseURL: "http://factory.localhost:3188",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    },
  },
  webServer: {
    command:
      "node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 3188 --strictPort",
    url: "http://127.0.0.1:3188",
    reuseExistingServer: false,
    timeout: 60000,
  },
});
