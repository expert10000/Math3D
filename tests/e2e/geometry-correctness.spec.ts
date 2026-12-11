import { test, expect } from "@playwright/test";
import { PNG } from "pngjs";
import { launchSurfaceApp, closeSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("Geometry withholds open-sheet volume in the Inspector, worker report and saved evidence", async ({}, info) => {
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const page = app.page, errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    if (await page.getByTestId("geometry-mode-workflow-expand").isVisible()) await page.getByTestId("geometry-mode-workflow-expand").click();
    await page.getByRole("button", { name: "Procedural", exact: true }).first().click();
    await page.getByTestId("geometry-professional-action-more").click();
    await page.getByTestId("geometry-procedural-script-editor").fill("clear\nadd plane as sheet width=2 height=2 z=5 name=Sheet\nselect sheet");
    await page.getByRole("button", { name: "Run script → scene", exact: true }).click();
    await page.getByTestId("geometry-professional-panel-analysis").click();
    await page.getByRole("button", { name: "volume / area / centroid / bounds" }).click();
    await expect(page.getByTestId("geometry-analysis-active-result")).toContainText("Basic metrics");
    await expect(page.getByTestId("geometry-analysis-active-result")).toContainText("Unavailable for this mesh");
    await expect(page.getByTestId("geometry-analysis-active-result")).toContainText("Enclosed volume withheld");
    await page.getByTestId("geometry-open-report").click();
    const report = page.getByTestId("geometry-report"), group = report.getByTestId("geometry-report-section-measurements");
    await group.getByRole("button", { name: "Recompute", exact: true }).click();
    await expect(group.locator('.geometry-report-result[data-status="current"]')).toContainText("Enclosed volume withheld");
    await expect(group).toContainText("discrete display Mesh");
    await report.locator(".geometry-report-export > summary").click();
    await report.getByRole("button", { name: "Save", exact: true }).click();
    const evidence = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.geometry.reports.v1") ?? "[]")[0]);
    const metrics = evidence.results.find((result: any) => result.kind === "basic-metrics" && result.status === "current");
    expect(metrics.outputs.some((output: any) => output.id === "volume")).toBe(false);
    expect(metrics.outputs.find((output: any) => output.id === "area").value).toBe(4);
    expect(evidence.sources.find((source: any) => source.id === "sheet").volume).toBeNull();
    await page.screenshot({ path: info.outputPath("geometry-open-sheet-qualified.png"), fullPage: true });
    expect(errors).toEqual([]);
  } finally { await closeSurfaceApp(app); }
});

test("Geometry cross-section measures and fills a torus ring while leaving its center open", async ({}, info) => {
  test.setTimeout(180000);
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const page = app.page, errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    if (await page.getByTestId("geometry-mode-workflow-expand").isVisible()) await page.getByTestId("geometry-mode-workflow-expand").click();
    await page.getByRole("button", { name: "Procedural", exact: true }).first().click();
    await page.getByTestId("geometry-professional-action-more").click();
    await page.getByTestId("geometry-procedural-script-editor").fill(
      "clear\nadd torus as ring radius=2 tube=0.5 radialSegments=12 tubularSegments=48 name=Ring\nselect ring");
    await page.getByRole("button", { name: "Run script → scene", exact: true }).click();
    await page.getByTestId("geometry-professional-panel-analysis").click();
    const viewer = page.getByTestId("geometry-viewer-panel");
    await viewer.getByRole("button", { name: "Fast", exact: true }).click();
    await viewer.getByRole("button", { name: "Planar", exact: true }).first().click();
    await expect(page.getByTestId("app-status-bar")).toContainText("camera planar · XY");

    const area = 96 * Math.sin(Math.PI / 24);
    await expect(page.getByTestId("geometry-section-area")).toHaveText(`area: ${area.toFixed(4)}`);
    await page.getByRole("button", { name: "section length / enclosed area" }).click();
    await expect(page.getByTestId("geometry-analysis-active-result")).toContainText(`Section enclosed area: ${area.toFixed(4)}`);

    const canvas = viewer.getByTestId("surface-viewer-canvas-host").locator("canvas");
    const cap = page.getByLabel("Show cap", { exact: true });
    await cap.uncheck();
    const before = PNG.sync.read(await canvas.screenshot({ path: info.outputPath("section-before-cap.png") }));
    await cap.check();
    await expect.poll(async () => {
      const after = PNG.sync.read(await canvas.screenshot({ path: info.outputPath("section-with-cap.png") }));
      if (before.width !== after.width || before.height !== after.height) return { materialChanged: false, changedInOpening: -1 };
      let changed = 0, changedInOpening = 0;
      const cx = before.width / 2, cy = before.height / 2;
      for (let y = Math.floor(cy * .22); y < cy * 1.78; y += 3) {
        for (let x = Math.floor(cx * .22); x < cx * 1.78; x += 3) {
          const pixel = (y * before.width + x) * 4;
          const difference = [0, 1, 2].reduce((sum, channel) =>
            sum + Math.abs(after.data[pixel + channel] - before.data[pixel + channel]), 0);
          if (difference < 24) continue;
          changed++;
          if (Math.abs(x - cx) < before.height * .04 && Math.abs(y - cy) < before.height * .04) changedInOpening++;
        }
      }
      return { materialChanged: changed > 100, changedInOpening };
    }).toEqual({ materialChanged: true, changedInOpening: 0 });
    await page.screenshot({ path: info.outputPath("geometry-section-ring-cap.png"), fullPage: true });

    expect(errors).toEqual([]);
  } finally { await closeSurfaceApp(app); }
});
