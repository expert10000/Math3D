import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:45167";
export default defineConfig({
  testDir: "./tests", testMatch: ["field-explorer-browser.spec.ts", "scientificBundleComparison.spec.ts"],
  timeout: 120_000, workers: 1, reporter: "list", outputDir: "test-results/field-browser",
  use: { baseURL, browserName: "chromium", locale: "pl-PL", viewport: { width: 1440, height: 900 },
    launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
    trace: "retain-on-failure" },
  webServer: { command: "npm --prefix renderer run preview -- --host 127.0.0.1 --port 45167 --strictPort",
    url: baseURL, reuseExistingServer: false, timeout: 30_000 },
});
