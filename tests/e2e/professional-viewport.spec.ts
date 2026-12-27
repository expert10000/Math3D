import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

type FrameWindow = Window & { stopMeshFrameCapture?: () => { frameIntervals: number[]; elapsedMs: number } };

async function openSheet(page: Page, side: number) {
  await page.getByRole("button", { name: "Mesh", exact: true }).first().click();
  await page.getByRole("button", { name: "Mesh tools", exact: true }).first().click();
  await page.getByTestId("mesh-workspace-source-summary").getByRole("button", { name: "+ Add" }).click();
  const panel = page.getByTestId("mesh-workspace-open-mesh-file");
  await panel.getByRole("checkbox", { name: "Weld coincident vertices" }).check();
  const width = side + 1;
  const source = ["o viewport_sheet"];
  for (let y = 0; y <= side; y++) for (let x = 0; x <= side; x++) source.push(`v ${x} ${y} 0`);
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const a = y * width + x + 1, b = a + 1, c = a + width, d = c + 1;
    source.push(`f ${a} ${b} ${d}`, `f ${a} ${d} ${c}`);
  }
  await panel.locator('input[type="file"]').setInputFiles({ name: "viewport_sheet.obj", mimeType: "text/plain",
    buffer: Buffer.from(source.join("\n")) });
  await expect(page.getByTestId("mesh-context-selection-label")).toHaveText("Selected object: viewport_sheet.obj");
  await panel.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByTestId("mesh-workspace-source-summary")).toContainText(/viewport.sheet/i);
}

async function recordFrames(page: Page, info: TestInfo, side: number, sampleWindow: string, operation: () => Promise<void>) {
  await page.evaluate(() => {
    const frames: number[] = [];
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(time) {
      frames.push(time);
      frame = requestAnimationFrame(tick);
    });
    (window as FrameWindow).stopMeshFrameCapture = () => {
      cancelAnimationFrame(frame);
      return { frameIntervals: frames.slice(1).map((current, i) => current - frames[i]), elapsedMs: performance.now() - start };
    };
  });
  await operation();
  const capture = await page.evaluate(() => (window as FrameWindow).stopMeshFrameCapture!());
  expect(capture.frameIntervals.length).toBeGreaterThan(0);
  const sorted = [...capture.frameIntervals].sort((a, b) => a - b);
  const quantile = (fraction: number) => sorted[Math.ceil(sorted.length * fraction) - 1];
  await info.attach("mesh-workbench-frame-delivery.json", { contentType: "application/json", body: Buffer.from(JSON.stringify({
    vertices: (side + 1) ** 2, faces: side * side * 2, sampleWindow,
    ...capture, p50Ms: quantile(.5), p95Ms: quantile(.95), maximumMs: sorted.at(-1),
  }, null, 2)) });
}

test("records frame delivery while Guided Mesh opens and analyzes 49,928 triangles", async ({}, info) => {
  test.setTimeout(150000);
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await openSheet(page, 158);
    await recordFrames(page, info, 158, "open Guided Mesh through current quality result", async () => {
      await page.getByTestId("open-module-study").click();
      const study = page.getByTestId("module-study");
      await expect(study.getByRole("button", { name: "Export report" })).toBeVisible({ timeout: 90000 });
      await expect(study.getByText("Vertices / faces", { exact: true }).locator("..").locator("dd")).toHaveText("25281 / 49928");
    });
  } finally { await closeSurfaceApp(ctx); }
});

test("records frame delivery while Full Mesh analyzes 100,352 triangles", async ({}, info) => {
  test.setTimeout(150000);
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await openSheet(page, 224);
    await page.getByTestId("open-module-study").click();
    const study = page.getByTestId("module-study");
    await expect(study.getByRole("alert")).toContainText(/100[\s,]?352 source faces/);
    await expect(study.getByRole("button", { name: "Export report" })).toHaveCount(0);
    await recordFrames(page, info, 224, "open Full Mesh Analysis through the full indexed topology result", async () => {
      await study.getByRole("button", { name: "Full analysis" }).click();
      await page.getByTestId("shared-inspector-tab-diagnostics").click();
      await page.getByTestId("mesh-topology-request-full-comparison").click();
      const report = page.getByTestId("mesh-topology-full-indexed-source");
      await expect(report).toContainText("Vertices 50625 · Faces 100352", { timeout: 90000 });
      await expect(report).toContainText(/Boundary edges 896/);
    });
  } finally { await closeSurfaceApp(ctx); }
});
