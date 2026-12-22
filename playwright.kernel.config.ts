import {defineConfig} from "@playwright/test";
export default defineConfig({
  testDir:"./tests/kernel-web",timeout:120000,expect:{timeout:20000},workers:1,retries:0,
  use:{baseURL:"http://127.0.0.1:4173",browserName:"chromium",viewport:{width:1440,height:900},trace:"retain-on-failure"},
  webServer: [
    { command: "node apps/web/server/worker-proxy.cjs", url: "http://127.0.0.1:8787/api/worker/diagnostics", reuseExistingServer: false, timeout: 30_000 },
    { command: "npm --prefix renderer run preview:web -- --host 127.0.0.1", url: "http://127.0.0.1:4173", reuseExistingServer: false, timeout: 60_000 },
  ],
});
