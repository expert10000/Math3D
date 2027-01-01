import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir:"./renderer/tests/comparison-browser", timeout:150_000, workers:1,
  outputDir:"test-results/hc120-large", reporter:"list",
  use:{baseURL:"http://127.0.0.1:4290",viewport:{width:1440,height:900},launchOptions:{args:["--enable-precise-memory-info"]}},
  webServer:{command:"npm --prefix renderer run dev -- --host 127.0.0.1 --port 4290",url:"http://127.0.0.1:4290",timeout:60_000},
});
