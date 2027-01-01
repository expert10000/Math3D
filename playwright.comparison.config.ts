import { defineConfig } from "@playwright/test";
const port=Number(process.env.MATH3D_COMPARISON_PORT ?? "4290");
const nvidia=process.env.MATH3D_COMPARISON_NVIDIA==="1";
const args=["--enable-precise-memory-info"];
if(nvidia)args.push("--use-angle=d3d11","--force_high_performance_gpu");
export default defineConfig({
  testDir:".",
  testMatch:["**/renderer/tests/comparison-browser/*.spec.ts","**/tests/e2e/comparisonElectron.benchmark.ts"],
  timeout:150_000, workers:1,
  outputDir:"test-results/hc140-comparison", reporter:"list",
  use:{baseURL:`http://127.0.0.1:${port}`,viewport:{width:1440,height:900},headless:!nvidia && process.env.MATH3D_COMPARISON_HEADED!=="1",
    launchOptions:{args}},
  webServer:{command:`npm --prefix renderer run dev -- --host 127.0.0.1 --port ${port} --strictPort`,
    url:`http://127.0.0.1:${port}`,timeout:60_000},
});
