import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/graph2d-web",
  testMatch: "**/rhLaboratory.spec.ts",
  timeout: 90_000,
  workers: 1,
  reporter: "list",
  outputDir: "test-results/rh-laboratory",
  use: { baseURL: "http://127.0.0.1:4189", browserName: "chromium", viewport: { width: 1440, height: 850 } },
  webServer: {
    command: "node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4189 --strictPort --outDir ../apps/web/dist",
    cwd: "renderer",
    url: "http://127.0.0.1:4189",
    reuseExistingServer: false,
    timeout: 30_000,
    env: { MATH3D_WEB_WORKER_PROXY_ENABLED: "0" },
  },
});
