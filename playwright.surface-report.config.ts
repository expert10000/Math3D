import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "surface-report.spec.ts",
  timeout: 120_000,
  expect: { timeout: 20_000 },
  workers: 1,
  reporter: "list",
  outputDir: "test-results/surface-report",
  use: { browserName: "chromium", viewport: { width: 1600, height: 1000 }, screenshot: "only-on-failure" },
  webServer: { command: "npm --prefix renderer run dev -- --host 127.0.0.1 --port 5179 --strictPort",
    url: "http://127.0.0.1:5179/", reuseExistingServer: !process.env.CI, timeout: 120_000 },
});
