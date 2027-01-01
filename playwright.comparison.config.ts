import { defineConfig } from "@playwright/test";
const port=Number(process.env.MATH3D_COMPARISON_PORT ?? "4290");
export default defineConfig({
  testDir:"./renderer/tests/comparison-browser", timeout:150_000, workers:1,
  outputDir:"test-results/hc140-comparison", reporter:"list",
  use:{baseURL:`http://127.0.0.1:${port}`,viewport:{width:1440,height:900},headless:process.env.MATH3D_COMPARISON_HEADED!=="1",
    launchOptions:{args:["--enable-precise-memory-info"]}},
  webServer:{command:`npm --prefix renderer run dev -- --host 127.0.0.1 --port ${port} --strictPort`,
    url:`http://127.0.0.1:${port}`,timeout:60_000},
});
